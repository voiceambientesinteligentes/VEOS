// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/alexa_padrao.js - nao editar a mao.
// IMPLANTACAO DA ALEXA (setor Tecnologia): nomes e rotinas PADRAO da VOICE, iguais em todo cliente, e o gerador do
// roteiro de cada casa (sem E/S; usado pela ferramenta alexa_roteiro do MCP/IA e pelos testes).
// Ideia: o programador monta no escritorio, numa conta modelo, as rotinas com ESTES nomes. Na casa do cliente instala os
// dispositivos com os MESMOS nomes (so muda o ambiente, quando for diferente) e compartilha as rotinas: as acoes casam
// sozinhas e so o que e particular (ambiente, objeto, nome do morador) e ajustado. A Amazon nao exporta rotinas nem as
// copia entre contas por API: o roteiro abaixo e o "manual de montagem" que reproduz tudo em minutos, inclusive depois
// de uma conta cair.

export const AMBIENTES_PADRAO = ["Sala", "Cozinha", "Suíte", "Quarto 1", "Quarto 2", "Quarto 3", "Escritório", "Varanda", "Home Theater", "Banheiro", "Lavabo", "Garagem", "Área externa"];

/** Tipos de dispositivo e o nome padrao: "<Tipo> <Ambiente>" (ex.: "Luz Sala", "Cortina Suíte"). */
export const TIPOS_DISPOSITIVO = {
  luz: "Luz", fita: "Fita LED", cortina: "Cortina", tv: "TV", ar: "Ar", som: "Som", ventilador: "Ventilador",
  tomada: "Tomada", fechadura: "Fechadura", portao: "Portão", camera: "Câmera", persiana: "Persiana",
};

const NOME_AMBIENTE_FIXO = new Set(["fechadura", "portao"]); // sem ambiente: "Fechadura Entrada"

/**
 * Rotinas padrao. gatilho: frase de voz (nome da rotina) e/ou horario/sensor sugerido. acoes: {fazer, tipo, onde}
 *   onde: "todos" (todo ambiente que tem o tipo) | "ambiente:<nome>" | "ambientes:<a|b>" | "fixo" (dispositivo unico)
 *   fazer: ligar | desligar | abrir | fechar | travar | destravar | brilho:<0-100> | falar:<texto>
 */
export const ROTINAS_PADRAO = [
  { id: "bom_dia", nome: "Bom dia", gatilho: { voz: "Alexa, bom dia", sugestao: "horário (ex.: 7:00) em dias úteis" },
    acoes: [{ fazer: "abrir", tipo: "cortina", onde: "todos" }, { fazer: "brilho:60", tipo: "luz", onde: "ambientes:Cozinha|Sala" }, { fazer: "falar:Bom dia! Tenha um ótimo dia.", tipo: null, onde: "fixo" }] },
  { id: "boa_noite", nome: "Boa noite", gatilho: { voz: "Alexa, boa noite", sugestao: "horário opcional (ex.: 23:00)" },
    acoes: [{ fazer: "desligar", tipo: "luz", onde: "todos" }, { fazer: "desligar", tipo: "fita", onde: "todos" }, { fazer: "desligar", tipo: "tv", onde: "todos" }, { fazer: "fechar", tipo: "cortina", onde: "todos" }, { fazer: "travar", tipo: "fechadura", onde: "fixo" }] },
  { id: "sai_de_casa", nome: "Saí de casa", gatilho: { voz: "Alexa, saí de casa", sugestao: "localização: ao sair da casa (opcional)" },
    acoes: [{ fazer: "desligar", tipo: "luz", onde: "todos" }, { fazer: "desligar", tipo: "fita", onde: "todos" }, { fazer: "desligar", tipo: "tv", onde: "todos" }, { fazer: "desligar", tipo: "ar", onde: "todos" }, { fazer: "desligar", tipo: "som", onde: "todos" }, { fazer: "travar", tipo: "fechadura", onde: "fixo" }] },
  { id: "cheguei", nome: "Cheguei em casa", gatilho: { voz: "Alexa, cheguei", sugestao: "localização: ao chegar (opcional)" },
    acoes: [{ fazer: "destravar", tipo: "fechadura", onde: "fixo" }, { fazer: "ligar", tipo: "luz", onde: "ambientes:Sala" }, { fazer: "falar:Bem-vindo(a) de volta.", tipo: null, onde: "fixo" }] },
  { id: "cinema", nome: "Modo cinema", gatilho: { voz: "Alexa, modo cinema", sugestao: "" },
    acoes: [{ fazer: "fechar", tipo: "cortina", onde: "ambientes:Home Theater|Sala" }, { fazer: "desligar", tipo: "luz", onde: "ambientes:Home Theater|Sala" }, { fazer: "brilho:15", tipo: "fita", onde: "ambientes:Home Theater|Sala" }, { fazer: "ligar", tipo: "tv", onde: "ambientes:Home Theater|Sala" }] },
  { id: "jantar", nome: "Modo jantar", gatilho: { voz: "Alexa, modo jantar", sugestao: "" },
    acoes: [{ fazer: "brilho:40", tipo: "luz", onde: "ambientes:Sala|Cozinha" }, { fazer: "ligar", tipo: "som", onde: "ambientes:Sala" }] },
  { id: "leitura", nome: "Modo leitura", gatilho: { voz: "Alexa, modo leitura", sugestao: "" },
    acoes: [{ fazer: "brilho:70", tipo: "luz", onde: "ambientes:Sala|Escritório|Suíte" }, { fazer: "desligar", tipo: "tv", onde: "todos" }] },
  { id: "visita", nome: "Modo visita", gatilho: { voz: "Alexa, modo visita", sugestao: "" },
    acoes: [{ fazer: "ligar", tipo: "luz", onde: "ambientes:Sala|Varanda|Área externa" }, { fazer: "abrir", tipo: "cortina", onde: "ambientes:Sala|Varanda" }, { fazer: "ligar", tipo: "som", onde: "ambientes:Sala" }] },
  { id: "apagar_tudo", nome: "Apagar tudo", gatilho: { voz: "Alexa, apagar tudo", sugestao: "" },
    acoes: [{ fazer: "desligar", tipo: "luz", onde: "todos" }, { fazer: "desligar", tipo: "fita", onde: "todos" }] },
  { id: "acender_tudo", nome: "Acender tudo", gatilho: { voz: "Alexa, acender tudo", sugestao: "" },
    acoes: [{ fazer: "ligar", tipo: "luz", onde: "todos" }, { fazer: "ligar", tipo: "fita", onde: "todos" }] },
];

const semAcento = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Nome padrao do dispositivo. renomear: { "Sala": "Sala de estar" } troca so o ambiente (particularidade da casa). */
export function nomeDoDispositivo(tipo, ambiente, renomear = {}) {
  const t = TIPOS_DISPOSITIVO[tipo];
  if (!t) throw new Error(`tipo de dispositivo desconhecido: ${tipo}`);
  if (NOME_AMBIENTE_FIXO.has(tipo)) return `${t} ${ambiente || "Entrada"}`;
  const amb = renomear[ambiente] ?? ambiente;
  return `${t} ${amb}`;
}

function textoDaAcao(fazer, nomeDisp) {
  if (fazer.startsWith("brilho:")) return `Ajustar o brilho de "${nomeDisp}" para ${fazer.slice(7)}%`;
  const v = { ligar: "Ligar", desligar: "Desligar", abrir: "Abrir", fechar: "Fechar", travar: "Travar", destravar: "Destravar" }[fazer];
  return `${v ?? fazer} "${nomeDisp}"`;
}

/**
 * Roteiro de implantacao de uma casa.
 * entrada: { cliente, ambientes: [{ nome, dispositivos: ["luz","cortina",...] }], renomear: { "Sala": "Sala de estar" },
 *   rotinas: ["bom_dia", ...] (padrao: todas), extras: [{ nome, voz, passos: ["..."] }], conta: "cliente"|"voice", email }
 * Devolve { dispositivos, rotinas, sem_acao, extras, checklist, markdown }.
 */
export function roteiroAlexa({ cliente, ambientes, renomear = {}, rotinas, extras = [], conta, email } = {}) {
  const lista = (ambientes ?? []).map((a) => ({ nome: String(a.nome ?? "").trim(), dispositivos: [...new Set((a.dispositivos ?? []).map((d) => semAcento(d)))] })).filter((a) => a.nome);
  if (!lista.length) throw new Error("informe ao menos um ambiente com seus dispositivos");
  for (const a of lista) for (const d of a.dispositivos) if (!TIPOS_DISPOSITIVO[d]) throw new Error(`dispositivo desconhecido em ${a.nome}: ${d} (use: ${Object.keys(TIPOS_DISPOSITIVO).join(", ")})`);

  const dispositivos = [];
  const nomesFixos = new Set();
  for (const a of lista) for (const d of a.dispositivos) {
    const nome = nomeDoDispositivo(d, NOME_AMBIENTE_FIXO.has(d) ? "Entrada" : a.nome, renomear);
    if (NOME_AMBIENTE_FIXO.has(d) && nomesFixos.has(nome)) continue;
    nomesFixos.add(nome);
    dispositivos.push({ ambiente: a.nome, tipo: d, nome });
  }
  const acha = (tipo, onde) => {
    const todos = dispositivos.filter((x) => x.tipo === tipo);
    if (onde === "todos" || onde === "fixo") return todos;
    const alvo = onde.replace(/^ambientes?:/, "").split("|").map(semAcento);
    return todos.filter((x) => alvo.includes(semAcento(x.ambiente)));
  };

  const escolhidas = ROTINAS_PADRAO.filter((r) => !rotinas || rotinas.includes(r.id));
  const sem_acao = [];
  const saida = escolhidas.map((r) => {
    const passos = [];
    for (const a of r.acoes) {
      if (a.fazer.startsWith("falar:")) { passos.push(`Alexa fala: "${a.fazer.slice(6)}"`); continue; }
      const alvos = acha(a.tipo, a.onde);
      if (!alvos.length) { sem_acao.push(`${r.nome}: sem ${TIPOS_DISPOSITIVO[a.tipo]} em ${a.onde === "todos" || a.onde === "fixo" ? "nenhum ambiente" : a.onde.replace(/^ambientes?:/, "").replace(/\|/g, " / ")}`); continue; }
      for (const d of alvos) passos.push(textoDaAcao(a.fazer, d.nome));
    }
    return { id: r.id, nome: r.nome, voz: r.gatilho.voz, sugestao: r.gatilho.sugestao, passos };
  }).filter((r) => r.passos.length);

  const checklist = [
    "Conta Amazon criada (dona: " + (conta === "voice" ? "VOICE" : "o cliente") + (email ? `, e-mail ${email}` : "") + ") e Echo registrado nela",
    "Dispositivos instalados e descobertos com EXATAMENTE os nomes da lista",
    "Receber as rotinas compartilhadas da conta modelo (ou montar pelo roteiro) e ligar as ações em amarelo aos dispositivos",
    "Testar cada rotina falando a frase e conferir o que acendeu, abriu e travou",
    "Registrar no VEOS: rotinas ativas, nomes particulares e quem é o dono da conta",
  ];
  const md = [
    `# Roteiro Alexa${cliente ? ` — ${cliente}` : ""}`,
    "", "## Dispositivos (nomes exatos)", ...dispositivos.map((d) => `- ${d.nome}  (${d.ambiente})`),
    "", "## Rotinas", ...saida.flatMap((r) => [`### ${r.nome}`, `Frase: "${r.voz}"${r.sugestao ? ` · ${r.sugestao}` : ""}`, ...r.passos.map((p, i) => `${i + 1}. ${p}`), ""]),
    ...(extras.length ? ["## Particulares da casa", ...extras.flatMap((e) => [`### ${e.nome}`, e.voz ? `Frase: "${e.voz}"` : "", ...(e.passos ?? []).map((p, i) => `${i + 1}. ${p}`), ""])] : []),
    ...(sem_acao.length ? ["## Sem ação nesta casa (conferir)", ...sem_acao.map((s) => `- ${s}`), ""] : []),
    "## Checklist", ...checklist.map((c) => `- [ ] ${c}`),
  ].join("\n");
  return { dispositivos, rotinas: saida, extras, sem_acao, checklist, markdown: md };
}
