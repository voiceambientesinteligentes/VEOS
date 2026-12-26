// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/cadastros.js - nao editar a mao.
// CADASTROS INTERNOS: catalogo TIPADO de cadastros que a empresa preenche pelo uso. Regras PURAS, sem DOM e sem rede;
// o servidor (functions/api/cadastros.ts) e a tela usam as mesmas funcoes. O catalogo nasce VAZIO: nenhum dado de exemplo.
// Privacidade: a direcao ve tudo; cada diretoria ve so os tipos do proprio setor. Tipos "sensiveis" (dados de pessoas, LGPD)
// ficam restritos a direcao e ao setor dono, e nem a lista agregada de vencimentos os mostra a outras diretorias.
import { numeroDigitado } from "./compras.js";

const campo = (id, rotulo, tipo = "texto", obrigatorio = false, extra = {}) => ({ id, rotulo, tipo, obrigatorio, ...extra });
const juntar = (...xs) => xs.map((x) => String(x ?? "").trim()).filter(Boolean).join(" · ");

export const ESTADOS_CADASTRO = { ativo: "Ativo", arquivado: "Arquivado" };
export const AMBIENTES = ["producao", "demonstracao", "homologacao", "simulacao"];

/** Ordem e nome das diretorias na tela. */
export const DIRETORIAS = [
  ["direcao", "Direção (CEO)"], ["pessoas", "Pessoas (CHRO)"], ["marketing", "Marketing (CMO)"], ["tecnologia", "Tecnologia (CIO)"],
  ["posvenda", "Pós-venda (CXO)"], ["operacoes", "Operações (COO)"], ["secretaria", "Secretaria"],
];

const SIM_NAO = [["sim", "Sim"], ["nao", "Não"]];

export const CATALOGO_CADASTROS = [
  // ---------------------------------------------------------------- Pessoas (CHRO)
  {
    id: "funcao_cargo", rotulo: "Funções e cargos", setor_id: "pessoas", sensivel: false, validade: null,
    descricao: "O que cada função faz, o que exige e quem cobre quando a pessoa falta.",
    campos: [
      campo("nome", "Nome da função", "texto", true),
      campo("missao", "Missão da função", "textarea", true, { dica: "Para que esta função existe." }),
      campo("competencias", "Competências exigidas", "textarea", true, { dica: "Separe por vírgula." }),
      campo("substituto", "Quem substitui", "texto", false, { dica: "Função ou pessoa que cobre nas ausências." }),
    ],
    titulo_de: (d) => d.nome,
  },
  {
    id: "colaborador", rotulo: "Colaboradores", setor_id: "pessoas", sensivel: true, validade: null,
    descricao: "Quem trabalha na empresa, em que função e com quantas horas disponíveis por semana.",
    campos: [
      campo("pessoa", "Nome da pessoa", "texto", true),
      campo("funcao", "Função", "texto", true),
      campo("vinculo", "Vínculo", "opcoes", true, { opcoes: [["clt", "CLT"], ["pj", "PJ"], ["estagio", "Estágio"], ["temporario", "Temporário"], ["socio", "Sócio"], ["outro", "Outro"]] }),
      campo("competencias", "Competências", "textarea", false, { dica: "Separe por vírgula." }),
      campo("horas_semana", "Disponibilidade semanal (horas)", "numero", true, { min: 0, max: 168 }),
    ],
    titulo_de: (d) => juntar(d.pessoa, d.funcao),
  },
  {
    id: "ausencia", rotulo: "Ausências", setor_id: "pessoas", sensivel: true, validade: null,
    descricao: "Férias, licenças e folgas, para a empresa saber quem não estará disponível.",
    campos: [
      campo("pessoa", "Pessoa", "texto", true),
      campo("tipo", "Tipo", "opcoes", true, { opcoes: [["ferias", "Férias"], ["licenca", "Licença"], ["folga", "Folga"], ["outro", "Outro"]] }),
      campo("inicio", "Início", "data", true),
      campo("fim", "Fim", "data", true),
    ],
    regras: (d) => (d.inicio && d.fim && d.fim < d.inicio ? [{ campo: "fim", mensagem: "O fim não pode ser antes do início." }] : []),
    titulo_de: (d) => juntar(d.pessoa, d.tipo ? { ferias: "férias", licenca: "licença", folga: "folga", outro: "outro" }[d.tipo] : ""),
  },
  {
    id: "treinamento", rotulo: "Treinamentos", setor_id: "pessoas", sensivel: true, validade: { campo: "validade", aviso_dias: 30 },
    descricao: "Cursos e treinamentos feitos. Se o treinamento vence, informe a validade para receber o aviso.",
    campos: [
      campo("pessoa", "Pessoa", "texto", true),
      campo("curso", "Curso ou treinamento", "texto", true),
      campo("data", "Data em que foi feito", "data", true),
      campo("validade", "Vale até", "data", false, { dica: "Deixe vazio se não vence." }),
    ],
    titulo_de: (d) => juntar(d.pessoa, d.curso),
  },
  {
    id: "certificado", rotulo: "Certificados", setor_id: "pessoas", sensivel: true, validade: { campo: "validade", aviso_dias: 30 },
    descricao: "Certificados das pessoas e até quando valem.",
    campos: [
      campo("pessoa", "Pessoa", "texto", true),
      campo("certificado", "Certificado", "texto", true),
      campo("validade", "Vale até", "data", true),
    ],
    titulo_de: (d) => juntar(d.pessoa, d.certificado),
  },
  {
    id: "avaliacao_desempenho", rotulo: "Avaliações de desempenho", setor_id: "pessoas", sensivel: true, validade: null,
    descricao: "Conversa de desempenho: período, resultado e o que ficou combinado.",
    campos: [
      campo("pessoa", "Pessoa", "texto", true),
      campo("periodo", "Período avaliado", "texto", true, { dica: "Ex.: segundo semestre." }),
      campo("resultado", "Resultado", "textarea", true),
      campo("combinados", "O que ficou combinado", "textarea", false),
    ],
    titulo_de: (d) => juntar(d.pessoa, d.periodo),
  },
  {
    id: "bem_em_custodia", rotulo: "Bens em custódia", setor_id: "pessoas", sensivel: true, validade: null,
    descricao: "Equipamentos e itens da empresa que estão com alguém.",
    campos: [
      campo("item", "Item", "texto", true),
      campo("pessoa", "Está com", "texto", true),
      campo("entregue_em", "Entregue em", "data", true),
      campo("devolvido_em", "Devolvido em", "data", false, { dica: "Deixe vazio enquanto não voltou." }),
    ],
    regras: (d) => (d.entregue_em && d.devolvido_em && d.devolvido_em < d.entregue_em ? [{ campo: "devolvido_em", mensagem: "A devolução não pode ser antes da entrega." }] : []),
    titulo_de: (d) => juntar(d.item, d.pessoa),
  },
  // ---------------------------------------------------------------- Marketing (CMO)
  {
    id: "pauta_editorial", rotulo: "Pauta editorial", setor_id: "marketing", sensivel: false, validade: null,
    descricao: "O que será publicado, onde e quando, e em que ponto está cada conteúdo.",
    campos: [
      campo("tema", "Tema", "texto", true),
      campo("canal", "Canal", "texto", true, { dica: "Ex.: Instagram, site, e-mail." }),
      campo("data_prevista", "Data prevista", "data", false),
      campo("responsavel", "Quem cuida", "texto", false),
      campo("andamento", "Situação do conteúdo", "opcoes", true, { opcoes: [["rascunho", "Rascunho"], ["revisao", "Em revisão"], ["aprovada", "Aprovada"], ["publicada", "Publicada"]] }),
    ],
    titulo_de: (d) => juntar(d.tema, d.canal),
  },
  {
    id: "imagem_autorizada", rotulo: "Imagens e conteúdos autorizados", setor_id: "marketing", sensivel: false, validade: { campo: "validade", aviso_dias: 30 },
    descricao: "Fotos, vídeos e textos de terceiros, com quem autorizou o uso. Sem autorização, não pode ser marcado como publicável.",
    campos: [
      campo("descricao", "O que é", "texto", true),
      campo("onde_esta", "Onde está o arquivo", "texto", true),
      campo("autor", "Autor", "texto", true),
      campo("autorizado_por", "Quem autorizou o uso", "texto", false, { dica: "Obrigatório para poder publicar." }),
      campo("validade", "A autorização vale até", "data", false),
      campo("publicavel", "Pode ser publicado?", "sim_nao", false, { dica: "Só pode ser \"Sim\" com autorização registrada e dentro da validade." }),
    ],
    regras: (d, hoje) => {
      if (d.publicavel !== "sim") return [];
      const e = [];
      if (!d.autorizado_por) e.push({ campo: "publicavel", mensagem: "Sem autorização registrada, não pode ser marcado como publicável. Informe quem autorizou o uso." });
      else if (d.validade && hoje && d.validade < hoje) e.push({ campo: "publicavel", mensagem: "A autorização está vencida; não pode ser marcado como publicável." });
      return e;
    },
    titulo_de: (d) => juntar(d.descricao, d.autor),
  },
  // ---------------------------------------------------------------- Tecnologia (CIO)
  {
    id: "integracao_inventario", rotulo: "Integrações do sistema", setor_id: "tecnologia", sensivel: false, validade: null,
    descricao: "As ligações do sistema com serviços de fora, para quê servem e como desfazer. Não guarde senhas nem chaves aqui.",
    campos: [
      campo("nome", "Nome da integração", "texto", true),
      campo("finalidade", "Para que serve", "textarea", true),
      campo("responsavel", "Responsável", "texto", true),
      campo("ultima_verificacao", "Última verificação", "data", false),
      campo("como_reverter", "Como desfazer", "textarea", true),
    ],
    titulo_de: (d) => d.nome,
  },
  {
    id: "mudanca_sistema", rotulo: "Mudanças no sistema", setor_id: "tecnologia", sensivel: false, validade: null,
    descricao: "Cada mudança feita no sistema, com o teste previsto e como voltar atrás.",
    campos: [
      campo("descricao", "O que muda", "textarea", true),
      campo("autor", "Quem fez", "texto", true),
      campo("teste_previsto", "Teste previsto", "textarea", true),
      campo("retorno_seguro", "Como voltar atrás", "textarea", true),
      campo("evidencia_revisao", "Prova de que foi revisada", "textarea", false, { dica: "Quem revisou e onde está o registro." }),
    ],
    titulo_de: (d) => String(d.descricao ?? "").slice(0, 90),
  },
  {
    id: "incidente_sistema", rotulo: "Incidentes do sistema", setor_id: "tecnologia", sensivel: false, validade: null,
    descricao: "Problemas que aconteceram, a causa, a correção e a conferência depois.",
    campos: [
      campo("descricao", "O que aconteceu", "textarea", true),
      campo("causa", "Causa", "textarea", false),
      campo("correcao", "Correção", "textarea", false),
      campo("verificacao_posterior", "Conferência depois da correção", "textarea", false, { dica: "O que provou que voltou ao normal." }),
    ],
    titulo_de: (d) => String(d.descricao ?? "").slice(0, 90),
  },
  {
    id: "padrao_tecnico", rotulo: "Padrões técnicos", setor_id: "tecnologia", sensivel: false, validade: null,
    descricao: "Padrões e ferramentas adotados, com versão e data de homologação.",
    campos: [
      campo("nome", "Nome", "texto", true),
      campo("descricao", "Descrição", "textarea", true),
      campo("versao", "Versão", "texto", false),
      campo("homologado_em", "Homologado em", "data", false),
    ],
    titulo_de: (d) => juntar(d.nome, d.versao),
  },
  // ---------------------------------------------------------------- Pós-venda (CXO)
  {
    id: "artigo_conhecimento", rotulo: "Artigos de conhecimento", setor_id: "posvenda", sensivel: false, validade: null,
    descricao: "Problemas conhecidos e a solução, para qualquer pessoa da equipe consultar.",
    campos: [
      campo("titulo", "Título", "texto", true),
      campo("problema", "Problema", "textarea", true),
      campo("solucao", "Solução", "textarea", true),
      campo("aplica_se_a", "Vale para", "texto", false, { dica: "Ex.: modelo, ambiente ou tipo de cliente." }),
    ],
    titulo_de: (d) => d.titulo,
  },
  {
    id: "criterio_qualidade", rotulo: "Critérios de qualidade", setor_id: "posvenda", sensivel: false, validade: null,
    descricao: "O que é um bom atendimento, como medir e qual a meta.",
    campos: [
      campo("criterio", "Critério", "texto", true),
      campo("como_medir", "Como medir", "textarea", true),
      campo("meta", "Meta", "texto", true),
    ],
    titulo_de: (d) => d.criterio,
  },
  // ---------------------------------------------------------------- Operações (COO)
  {
    id: "capacidade_papel", rotulo: "Capacidade por papel", setor_id: "operacoes", sensivel: false, validade: null,
    descricao: "Quantas horas por semana cada papel consegue entregar e quem cobre.",
    campos: [
      campo("papel", "Papel", "texto", true),
      campo("horas_semana", "Horas por semana", "numero", true, { min: 0, max: 168 }),
      campo("restricoes", "Restrições", "textarea", false),
      campo("quem_cobre", "Quem cobre", "texto", false),
    ],
    titulo_de: (d) => d.papel,
  },
  // ---------------------------------------------------------------- Secretaria
  {
    id: "reuniao_agenda", rotulo: "Agenda de reuniões", setor_id: "secretaria", sensivel: false, validade: null,
    descricao: "Reuniões marcadas. O sistema avisa se uma mesma pessoa já estiver em outra reunião no mesmo horário.",
    campos: [
      campo("titulo", "Título", "texto", true),
      campo("data", "Data", "data", true),
      campo("hora", "Hora", "texto", true, { formato: "hora", dica: "Formato 14:30." }),
      campo("duracao_min", "Duração (minutos)", "numero", false, { min: 5, max: 1440, dica: "Se vazio, vale 60 minutos." }),
      campo("participantes", "Participantes", "textarea", true, { dica: "Um nome por linha ou separados por vírgula." }),
      campo("pauta", "Pauta", "textarea", false),
    ],
    titulo_de: (d) => juntar(d.titulo, d.data ? d.data.split("-").reverse().join("/") : "", d.hora),
  },
  {
    id: "documento_controle", rotulo: "Documentos sob controle", setor_id: "secretaria", sensivel: false, validade: { campo: "proxima_revisao", aviso_dias: 30 },
    descricao: "Documentos importantes: quem cuida, onde ficam, por quanto tempo guardar e quando revisar. Não anexe o documento aqui.",
    campos: [
      campo("nome", "Nome do documento", "texto", true),
      campo("responsavel", "Responsável", "texto", true),
      campo("onde_fica", "Onde fica guardado", "texto", true),
      campo("retencao", "Por quanto tempo guardar", "texto", false, { dica: "Ex.: 5 anos." }),
      campo("proxima_revisao", "Próxima revisão", "data", false),
    ],
    titulo_de: (d) => d.nome,
  },
  // ---------------------------------------------------------------- Direção (CEO)
  {
    id: "objetivo_estrategico", rotulo: "Objetivos estratégicos", setor_id: "direcao", sensivel: false, validade: null,
    descricao: "Para onde a empresa quer ir. Objetivo proposto não se mistura com o vigente.",
    campos: [
      campo("objetivo", "Objetivo", "textarea", true),
      campo("responsavel", "Responsável", "texto", true),
      campo("prazo", "Prazo", "data", false),
      campo("indicador", "Como saberemos que deu certo", "texto", true),
      campo("situacao", "Situação", "opcoes", true, { opcoes: [["proposto", "Proposto"], ["vigente", "Vigente"]] }),
    ],
    titulo_de: (d) => String(d.objetivo ?? "").slice(0, 90),
  },
  {
    id: "pauta_conselho", rotulo: "Pauta do conselho", setor_id: "direcao", sensivel: false, validade: null,
    descricao: "O que levar ao conselho em cada mês, com os dois lados e o que só o fundador decide.",
    campos: [
      campo("mes", "Mês", "texto", true, { dica: "Ex.: março de 2027." }),
      campo("tema", "Tema", "texto", true),
      campo("a_favor", "Argumentos a favor", "textarea", false),
      campo("riscos", "Riscos", "textarea", false),
      campo("reservado_fundador", "Itens reservados ao fundador", "textarea", false),
    ],
    titulo_de: (d) => juntar(d.mes, d.tema),
  },
];

export const TIPOS_POR_ID = Object.fromEntries(CATALOGO_CADASTROS.map((t) => [t.id, t]));

// ------------------------------------------------------------------------------------------------ acesso

/** O perfil pode ver e escrever neste tipo? Direcao: tudo. Demais: so os tipos do proprio setor (sensiveis inclusive, quando e o setor dono). */
export function podeAcessarTipo(tipo, eu) {
  if (!tipo || !eu) return false;
  return eu.papel === "direcao" || tipo.setor_id === eu.papel;
}

export const tiposVisiveis = (eu) => CATALOGO_CADASTROS.filter((t) => podeAcessarTipo(t, eu));

/** Um cadastro (linha) e visivel ao perfil? Usa o tipo do catalogo. */
export const visivelPara = (cadastro, eu) => podeAcessarTipo(TIPOS_POR_ID[cadastro?.tipo], eu);

/** Agrupa tipos por diretoria na ordem de DIRETORIAS. Ignora grupos vazios. */
export function agruparPorDiretoria(tipos) {
  return DIRETORIAS.map(([setor_id, rotulo]) => ({ setor_id, rotulo, tipos: tipos.filter((t) => t.setor_id === setor_id) })).filter((g) => g.tipos.length);
}

/** Versao do tipo sem funcoes (segura para JSON). */
export const descreverTipo = (t) => ({ id: t.id, rotulo: t.rotulo, setor_id: t.setor_id, descricao: t.descricao, sensivel: t.sensivel, validade: t.validade });

// ------------------------------------------------------------------------------------------------ validacao

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const LIMITE = { texto: 200, textarea: 2000 };

export function dataValida(s) {
  if (typeof s !== "string" || !DATA_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const vazio = (v) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

/**
 * Valida os dados de um cadastro contra o tipo. MESMA funcao no servidor e na tela.
 * Devolve { ok, erros:[{campo,mensagem}], dados (limpos, so campos do tipo), titulo, validade }.
 * `hoje` (AAAA-MM-DD) so e usado por regras que dependem da data (autorizacao vencida).
 */
export function validarCadastro(tipoId, dados, hoje = null) {
  const tipo = TIPOS_POR_ID[tipoId];
  if (!tipo) return { ok: false, erros: [{ campo: null, mensagem: "Tipo de cadastro desconhecido." }], dados: {}, titulo: "", validade: null };
  const entrada = dados && typeof dados === "object" && !Array.isArray(dados) ? dados : {};
  const limpo = {};
  const erros = [];
  for (const c of tipo.campos) {
    let v = entrada[c.id];
    if (vazio(v)) {
      if (c.obrigatorio) erros.push({ campo: c.id, mensagem: `${c.rotulo}: preencha este campo.` });
      continue;
    }
    if (c.tipo === "texto" || c.tipo === "textarea") {
      v = String(v).trim();
      if (v.length > LIMITE[c.tipo]) { erros.push({ campo: c.id, mensagem: `${c.rotulo}: use no máximo ${LIMITE[c.tipo]} letras.` }); continue; }
      if (c.formato === "hora" && !HORA_RE.test(v)) { erros.push({ campo: c.id, mensagem: `${c.rotulo}: use o formato 14:30.` }); continue; }
    } else if (c.tipo === "data") {
      v = String(v).trim();
      if (!dataValida(v)) { erros.push({ campo: c.id, mensagem: `${c.rotulo}: informe uma data válida.` }); continue; }
    } else if (c.tipo === "numero") {
      const n = typeof v === "number" ? v : Number(numeroDigitado(v));
      if (!Number.isFinite(n)) { erros.push({ campo: c.id, mensagem: `${c.rotulo}: informe um número.` }); continue; }
      if ((c.min !== undefined && n < c.min) || (c.max !== undefined && n > c.max)) { erros.push({ campo: c.id, mensagem: `${c.rotulo}: use um valor entre ${c.min ?? "-∞"} e ${c.max ?? "∞"}.` }); continue; }
      v = n;
    } else if (c.tipo === "opcoes") {
      v = String(v);
      if (!c.opcoes.some(([valor]) => valor === v)) { erros.push({ campo: c.id, mensagem: `${c.rotulo}: escolha uma das opções.` }); continue; }
    } else if (c.tipo === "sim_nao") {
      v = v === true ? "sim" : v === false ? "nao" : String(v);
      if (v !== "sim" && v !== "nao") { erros.push({ campo: c.id, mensagem: `${c.rotulo}: responda Sim ou Não.` }); continue; }
    }
    limpo[c.id] = v;
  }
  if (!erros.length && tipo.regras) erros.push(...tipo.regras(limpo, hoje));
  const titulo = erros.length ? "" : String(tipo.titulo_de(limpo) || "").trim().slice(0, 200);
  if (!erros.length && titulo.length < 2) erros.push({ campo: null, mensagem: "Não foi possível montar o título: preencha os campos principais." });
  return { ok: erros.length === 0, erros, dados: limpo, titulo, validade: extrairValidade(tipoId, limpo) };
}

/** Data de validade (AAAA-MM-DD) que vai para a coluna `validade`, ou null. */
export function extrairValidade(tipoId, dados) {
  const t = TIPOS_POR_ID[tipoId];
  const v = t?.validade ? dados?.[t.validade.campo] : null;
  return typeof v === "string" && dataValida(v) ? v : null;
}

// ------------------------------------------------------------------------------------------------ validade

const diasEntre = (a, b) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 864e5);

export const ROTULO_SITUACAO = {
  vencido: ["Vencido", "risk"],
  a_vencer: ["Vence em breve", "warn"],
  em_dia: ["Em dia", "ok"],
  sem_validade: ["Sem validade", "neutral"],
};

/**
 * Situacao de validade de um cadastro. `hoje` = AAAA-MM-DD. O proprio dia da validade ainda vale.
 * 'vencido' (data ja passou), 'a_vencer' (dentro do aviso do tipo), 'em_dia' ou 'sem_validade'. `dias` = dias ate vencer (negativo se vencido).
 */
export function situacaoValidade(cadastro, hoje) {
  const t = TIPOS_POR_ID[cadastro?.tipo];
  if (!t?.validade) return { situacao: "sem_validade", data: null, dias: null };
  const bruta = cadastro.validade ?? cadastro.dados?.[t.validade.campo] ?? null;
  const data = typeof bruta === "string" ? bruta.slice(0, 10) : null;
  if (!data || !dataValida(data)) return { situacao: "sem_validade", data: null, dias: null };
  const dias = diasEntre(data, hoje);
  const situacao = dias < 0 ? "vencido" : dias <= t.validade.aviso_dias ? "a_vencer" : "em_dia";
  return { situacao, data, dias };
}

/** Itens ativos vencidos ou a vencer, ordenados do mais urgente ao menos. Para o painel de excecoes. */
export function aVencer(cadastros, hoje) {
  return (cadastros ?? [])
    .filter((c) => (c.estado ?? "ativo") === "ativo")
    .map((c) => ({ c, s: situacaoValidade(c, hoje) }))
    .filter(({ s }) => s.situacao === "vencido" || s.situacao === "a_vencer")
    .sort((x, y) => x.s.dias - y.s.dias)
    .map(({ c, s }) => ({ id: c.id, tipo: c.tipo, setor_id: c.setor_id ?? TIPOS_POR_ID[c.tipo]?.setor_id, titulo: c.titulo, data: s.data, dias: s.dias, situacao: s.situacao }));
}

// ------------------------------------------------------------------------------------------------ agenda

const semAcento = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "");
export const listaDePessoas = (texto) => [...new Set(String(texto ?? "").split(/[,;\n]/).map((x) => semAcento(x.trim().toLowerCase())).filter(Boolean))];

function intervalo(d) {
  if (!d?.data || !HORA_RE.test(String(d.hora ?? ""))) return null;
  const ini = Date.parse(`${d.data}T${d.hora}:00Z`) / 60000;
  const dur = Number.isFinite(Number(d.duracao_min)) && Number(d.duracao_min) > 0 ? Number(d.duracao_min) : 60;
  return Number.isFinite(ini) ? [ini, ini + dur] : null;
}

/**
 * Reunioes que colidem com a nova para o MESMO participante. `novo` e `existentes[i]` = { id?, titulo?, dados }.
 * Devolve [{ id, titulo, em_comum:[nomes normalizados] }]. Ignora a propria reuniao (mesmo id).
 */
export function conflitosDeAgenda(novo, existentes) {
  const a = intervalo(novo?.dados);
  if (!a) return [];
  const minhas = new Set(listaDePessoas(novo.dados.participantes));
  const out = [];
  for (const e of existentes ?? []) {
    if (novo.id && e.id === novo.id) continue;
    const b = intervalo(e.dados);
    if (!b || !(a[0] < b[1] && b[0] < a[1])) continue;
    const comum = listaDePessoas(e.dados.participantes).filter((p) => minhas.has(p));
    if (comum.length) out.push({ id: e.id, titulo: e.titulo ?? e.dados.titulo ?? "reunião", em_comum: comum });
  }
  return out;
}

/** Valor de um campo para mostrar ao usuario (rotulo da opcao, data dd/mm/aaaa, Sim/Nao). */
export function valorLegivel(c, v) {
  if (vazio(v)) return "—";
  if (c.tipo === "opcoes") return c.opcoes.find(([x]) => x === v)?.[1] ?? String(v);
  if (c.tipo === "sim_nao") return v === "sim" ? "Sim" : "Não";
  if (c.tipo === "data") return String(v).split("-").reverse().join("/");
  if (c.tipo === "numero") return String(v).replace(".", ",");
  return String(v);
}
