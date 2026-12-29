// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/entrega_casa.js - nao editar a mao.
// ENTREGA DA CASA: o que falta para finalizar, o guia do cliente (as frases da Alexa por ambiente) e a planta em que se toca. Sem E/S.
// Pedido do Fernando (29/12/2026): sem o backup da casa a entrega NAO finaliza. E a unica trava; o resto continua so aviso.
// Tudo sai da ficha da instalacao. Nunca inventa ambiente, medida nem frase: sem posicao guardada, a planta e um desenho sem escala.
// As formas "ligue/desligue <nome>" e "ligue <cena>" sao as da documentacao da Amazon para o portugues (Alexa.PowerController e
// Alexa.SceneController, conferidas em 29/12/2026); a frase escrita no backup sempre vence.
import { backupVazio, situacaoDoBackup, usaAlexa } from "./casa_backup.js";

export const PAGINA_GUIA = "https://voiceambientesinteligentes.github.io/VEOS/guia/";
export const linkDoGuia = (codigo) => `${PAGINA_GUIA}#${codigo}`;
export const GARANTIA_MESES = 12; // decisao do Fernando em 25/12/2026
export const CONTATO_VOICE = { telefone: "(47) 3056-1121", ligar: "tel:+554730561121", whatsapp: "https://wa.me/554730561121" };
const ASSIST = "Assist local com satélite de voz", ACEITA = "Aceita";

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/, SHA_RE = /^[0-9a-f]{64}$/;
const txt = (v, max) => String(v ?? "").trim().slice(0, max);
const sem = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const chaveDoComodo = (nome) => sem(nome).replace(/ /g, "-").slice(0, 60);
const contem = (texto, nome) => Boolean(nome) && ` ${texto} `.includes(` ${nome} `);
const linhas = (s) => String(s ?? "").split(/\n|;/).map((x) => x.trim()).filter(Boolean);

// ---------------------------------------------------------------- finalizar
/** null = pode finalizar. Senao, o que falta, em frases curtas. Casa sem Alexa: vale o backup da central. */
export function travaDaEntrega(ficha, arquivos = []) {
  const s = situacaoDoBackup(ficha, arquivos);
  if (s.estado === "completo") return null;
  const qual = s.usa_alexa ? "da Alexa" : "da casa";
  return { estado: s.estado, usa_alexa: s.usa_alexa, faltas: s.faltas, titulo: s.estado === "sem" ? `Falta o backup ${qual}` : `O backup ${qual} está incompleto`,
    texto: `Entrega não finalizada: ${s.estado === "sem" ? "falta" : "está incompleto"} o backup ${qual}. Falta ${s.faltas.join("; ")}. Faça na aba Backup da casa e finalize de novo.` };
}
/** Esta gravacao encerra a entrega? (etapa Aceita ou o passo do aceite marcado agora) */
export const estaFinalizando = (antes, depois) => (depois?.etapa === ACEITA && antes?.etapa !== ACEITA) || Boolean(depois?.passos?.kit_aceite && !antes?.passos?.kit_aceite);
export function finalizarEntrega(ficha, { hoje, por = "" }) {
  return { ...ficha, etapa: ACEITA, passos: { ...ficha.passos, kit_aceite: ficha.passos?.kit_aceite ?? { em: hoje, por } }, entrega: { ...entregaVazia(), ...ficha.entrega, entregue_em: ficha.entrega?.entregue_em || hoje } };
}
/** Mesmo dia, 12 meses depois (29/02 vira 28/02). */
export function garantiaAte(data, meses = GARANTIA_MESES) {
  if (!DATA_RE.test(String(data ?? ""))) return "";
  const [a, m, d] = data.split("-").map(Number), alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
  alvo.setUTCDate(Math.min(d, new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate()));
  return alvo.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- o que a ficha guarda
export const entregaVazia = () => ({ titulo: "", entregue_em: "", fundo: "", comodos: [], conferidos: {} });
const LIMITE = 100, MINIMO = 8; // a planta vai de 0 a 100 nos dois lados
const medida = (v, min, max) => Math.min(max, Math.max(min, Math.round((Number(v) || 0) * 10) / 10));
/** Dentro da planta e sem comodo pequeno demais para tocar. */
export const ajeitar = (c) => { const w = medida(c.w, MINIMO, LIMITE), h = medida(c.h, MINIMO, LIMITE); return { ...c, w, h, x: medida(c.x, 0, LIMITE - w), y: medida(c.y, 0, LIMITE - h) }; };
export function normalizarEntrega(e) {
  if (!e || typeof e !== "object" || Array.isArray(e)) return null;
  const r = entregaVazia(), usados = new Set();
  r.titulo = txt(e.titulo, 80);
  r.entregue_em = DATA_RE.test(String(e.entregue_em ?? "")) ? e.entregue_em : "";
  r.fundo = SHA_RE.test(String(e.fundo ?? "")) ? e.fundo : "";
  for (const c of (Array.isArray(e.comodos) ? e.comodos : []).slice(0, 80)) {
    const nome = txt(c?.nome, 60), k = chaveDoComodo(nome);
    if (!k || usados.has(k)) continue;
    usados.add(k);
    r.comodos.push({ nome, ...(({ x, y, w, h }) => ({ x, y, w, h }))(ajeitar(c)), ...(c.oculto === true ? { oculto: true } : {}) });
  }
  for (const [k, v] of Object.entries(e.conferidos && typeof e.conferidos === "object" ? e.conferidos : {}).slice(0, 80)) if (/^[a-z0-9-]{1,60}$/.test(k) && v) r.conferidos[k] = { em: txt(v.em, 10), por: txt(v.por, 80) };
  return r.titulo || r.entregue_em || r.fundo || r.comodos.length || Object.keys(r.conferidos).length ? r : null;
}

// ---------------------------------------------------------------- ambientes, aparelhos e frases
const SEM_COMODO = new Set(["", "definir ambiente", "sem ambiente"]);
const CASA_TODA = /^(a )?(casa|casa toda|casa inteira|toda a casa|geral|todos|todas|tudo|apartamento|todos os ambientes|todas as luzes|luzes da casa)$/;
// quem abre a casa nunca vai no guia: o link pode ser repassado, e a frase abriria a porta
const SEGURANCA = /\b(portao|portoes|fechadura|fechaduras|tranca|trancar|destrancar|destranca|destranque|travar porta|destravar|destrave|alarme|desarmar|desarme|armar|cofre|camera|cameras|interfone|porteiro|cerca eletrica|abrir (?:a )?porta|abra (?:a )?porta)\b/;
const ABRE_A_CASA = /\b(destranc\w*|destrav\w*|desarm\w*|(?:abr\w*|ligar?|acion\w*) (?:o |a )?(?:portao|porta|fechadura))\b/;
const dominio = (i) => String(i.entidade ?? "").split(".")[0];
const PELO_DOMINIO = { light: "luz", cover: "abre", climate: "clima", media_player: "midia", fan: "outro", scene: "cena", script: "cena", lock: "seguranca", alarm_control_panel: "seguranca", camera: "seguranca", binary_sensor: "sensor", sensor: "sensor" };
export function tipoDoAparelho(i) {
  const n = sem(`${i.alexa_nome || ""} ${i.nome || ""}`), d = PELO_DOMINIO[dominio(i)];
  if (d === "seguranca" || SEGURANCA.test(n)) return "seguranca";
  if (d) return d;
  if (/\b(cortinas?|persianas?|toldos?|blackouts?)\b/.test(n)) return "abre";
  if (/\b(luz|luzes|luminarias?|abajur|abajures|lustres?|leds?|spots?|pendentes?|arandelas?|fitas?|plafons?|lampadas?|balizadores?|sancas?)\b/.test(n)) return "luz";
  if (/\b(ar|ar condicionado|climatizador|aquecedor)\b/.test(n)) return "clima";
  if (/\b(tv|tvs|televisao|som|soundbar|projetor|receiver)\b/.test(n)) return "midia";
  return "outro";
}
const APAGA = /\b(deslig\w*|apag\w*|boa noite)\b/, ACENDE = /\b(lig(?:ar|ue|a)|acend\w*|brilho|ilumin\w*)\b/;
const comPalavra = (frase, palavra) => { const f = frase.replace(/^["“”']+|["“”'.]+$/g, "").trim(); return new RegExp(`^${palavra}\\b`, "i").test(f) ? f.replace(/^\S+?,?\s+/, `${palavra}, `) : `${palavra}, ${f.charAt(0).toLowerCase()}${f.slice(1)}`; };
const luzDaFrase = (t) => (APAGA.test(sem(t)) ? "apaga" : ACENDE.test(sem(t)) ? "acende" : "toca");

/** A palavra que acorda o Echo desta casa, se o backup disser que nao e "Alexa". */
function palavraDaCasa(b) {
  for (const e of b.partes.echos) { const m = sem(e.ajustes).match(/ativacao (alexa|echo|amazon|computador|ziggy)\b/); if (m) return m[1].charAt(0).toUpperCase() + m[1].slice(1); }
  return "Alexa";
}
function frasesDoAparelho(i, tipo, voz) {
  if (!voz.palavra) return [];
  const luz = (t) => (tipo === "luz" ? luzDaFrase(t) : "toca");
  const escritas = linhas(i.alexa_comando).map((f) => comPalavra(f, voz.palavra));
  if (escritas.length) return escritas.map((texto) => ({ texto, luz: luz(texto), escrita: true }));
  const nome = voz.assist ? (i.entidade ? i.entidade_nome || i.nome : "") : i.alexa_nome;
  if (!nome || tipo === "sensor") return [];
  const verbos = tipo === "abre" ? ["abra", "feche"] : tipo === "cena" ? ["ligue"] : ["ligue", "desligue"];
  return verbos.map((v) => ({ texto: `${voz.palavra}, ${v} ${nome}`, luz: tipo === "luz" ? (v === "ligue" ? "acende" : "apaga") : "toca", escrita: false }));
}

/** Comodos na ordem da ficha, com aparelhos, grupo e Echo de cada um. O comodo vem do aparelho, do Echo ou do grupo da Alexa. */
export function comodosDaCasa(ficha) {
  const b = ficha.backup ?? backupVazio(), mapa = new Map(), geral = [];
  const abrir = (nome) => { const k = chaveDoComodo(nome); if (!mapa.has(k)) mapa.set(k, { id: k, nome: String(nome).trim(), itens: [], grupos: [], echos: [] }); return mapa.get(k); };
  const vale = (nome) => !SEM_COMODO.has(sem(nome)), casa = (nome) => CASA_TODA.test(sem(nome));
  const membros = b.partes.grupos.map((g) => ({ g, nomes: new Set(linhas(String(g.dispositivos).replace(/, /g, "\n")).map(sem)) }));
  for (const i of ficha.itens ?? []) {
    if (!i.nome && !i.alexa_nome) continue;
    let onde = i.ambiente;
    if (!vale(onde)) onde = membros.find((m) => !casa(m.g.nome) && m.nomes.has(sem(i.alexa_nome || i.nome)))?.g.nome ?? "";
    if (!vale(onde) || casa(onde)) geral.push(i); else abrir(onde).itens.push(i);
  }
  for (const e of b.partes.echos) if (vale(e.ambiente) && !casa(e.ambiente)) abrir(e.ambiente).echos.push(e.nome);
  const gruposGerais = [];
  for (const { g, nomes } of membros) {
    if (casa(g.nome)) { gruposGerais.push(g); continue; }
    const mesmo = mapa.get(chaveDoComodo(g.nome)), donos = [...mapa.values()].filter((c) => c.itens.some((i) => nomes.has(sem(i.alexa_nome || i.nome))));
    if (mesmo) mesmo.grupos.push(g); else if (donos.length === 1) donos[0].grupos.push(g); else if (donos.length) gruposGerais.push(g); else abrir(g.nome).grupos.push(g);
  }
  return { comodos: [...mapa.values()], geral, gruposGerais };
}

// ---------------------------------------------------------------- planta
/** Sem posicao guardada: comodos do mesmo tamanho, lado a lado (desenho sem escala). Quem entrega arrasta para o lugar certo. */
export function plantaPadrao(n) {
  if (!n) return [];
  const colunas = n === 1 ? 1 : n <= 4 ? 2 : n <= 12 ? 3 : 4, filas = Math.ceil(n / colunas), alto = LIMITE / filas, r = [];
  for (let f = 0; f < filas; f++) { const quantos = Math.min(colunas, n - f * colunas), largo = LIMITE / quantos; for (let c = 0; c < quantos; c++) r.push({ x: c * largo, y: f * alto, w: largo, h: alto }); }
  return r;
}
function vaga(postos) {
  const w = 24, h = 20, bate = (x, y) => postos.some((p) => x < p.x + p.w - 0.5 && x + w > p.x + 0.5 && y < p.y + p.h - 0.5 && y + h > p.y + 0.5);
  for (let y = 0; y <= LIMITE - h; y += 4) for (let x = 0; x <= LIMITE - w; x += 4) if (!bate(x, y)) return { x, y, w, h };
  return { x: 38, y: 40, w, h };
}
/** Posicao de cada comodo: a guardada, e a vaga livre para o comodo que apareceu depois. */
export function plantaDaCasa(ficha) {
  const { comodos } = comodosDaCasa(ficha), guardada = new Map((ficha.entrega?.comodos ?? []).map((c) => [chaveDoComodo(c.nome), c]));
  if (!comodos.some((c) => guardada.has(c.id))) { const p = plantaPadrao(comodos.length); return comodos.map((c, i) => ({ id: c.id, nome: c.nome, ...p[i], oculto: false })); }
  const postos = comodos.filter((c) => guardada.has(c.id)).map((c) => guardada.get(c.id));
  return comodos.map((c) => {
    const g = guardada.get(c.id);
    if (g) return { id: c.id, nome: c.nome, x: g.x, y: g.y, w: g.w, h: g.h, oculto: g.oculto === true };
    const v = vaga(postos); postos.push(v);
    return { id: c.id, nome: c.nome, ...v, oculto: false };
  });
}

// ---------------------------------------------------------------- o guia
/** O guia do cliente, pronto para desenhar. So nomes, comodos e frases: nada de conta, endereco, central, rede, notas ou orcamento.
 *  fora = o que ficou de fora por seguranca e a_confirmar = frases montadas pelo nome (so para quem entrega; nao vao no link). */
export function guiaDaCasa({ titulo = "", ficha }) {
  const b = ficha.backup ?? backupVazio(), alexa = usaAlexa(ficha), assist = !alexa && ficha.modo === ASSIST;
  const voz = { palavra: alexa ? palavraDaCasa(b) : assist ? "Assist" : "", assist }, { comodos, geral, gruposGerais } = comodosDaCasa(ficha);
  const lugar = new Map(plantaDaCasa(ficha).map((p) => [p.id, p])), fora = [], aConfirmar = [], usadas = new Set();
  const frases = (l) => l.filter((f) => { const k = sem(f.texto); if (usadas.has(k)) return false; usadas.add(k); if (!f.escrita) aConfirmar.push(f.texto); return true; }).map(({ texto, luz }) => ({ texto, luz }));
  const aparelhos = (itens) => itens.flatMap((i) => {
    const tipo = tipoDoAparelho(i), nome = i.alexa_nome || i.nome;
    if (tipo === "seguranca") { fora.push(nome); return []; }
    const f = frases(frasesDoAparelho(i, tipo, voz));
    return f.length || (!voz.palavra && tipo !== "sensor") ? [{ nome, tipo, frases: f }] : [];
  });
  const doGrupo = (g) => { const f = frases([{ texto: `${voz.palavra}, ligue ${g.nome}`, luz: "acende", escrita: false }, { texto: `${voz.palavra}, desligue ${g.nome}`, luz: "apaga", escrita: false }]); return f.length ? [{ nome: g.nome, tipo: "grupo", frases: f }] : []; };
  const todos = comodos.map((c) => c.id), visiveis = new Set(todos.filter((k) => !lugar.get(k)?.oculto));
  const salas = comodos.filter((c) => visiveis.has(c.id)).map((c) => { const p = lugar.get(c.id); return { id: c.id, nome: c.nome, x: p.x, y: p.y, w: p.w, h: p.h, itens: [...(alexa ? c.grupos.filter((g) => !SEGURANCA.test(sem(g.nome))).flatMap(doGrupo) : []), ...aparelhos(c.itens)], frases: [] }; });
  const casa = { itens: [...(alexa ? gruposGerais.flatMap(doGrupo) : []), ...aparelhos(geral)], frases: [], sozinha: [] };

  // rotinas e cenas: o que cada linha faz diz quais comodos respondem na planta
  const reage = (nome, passos) => {
    const acende = new Set(), apaga = new Set(), toca = new Set();
    for (const p of passos) {
      const t = sem(p), geralDaLinha = /\b(tudo|todas|todos|casa toda|casa inteira)\b/.test(t), sao = APAGA.test(t) ? apaga : ACENDE.test(t) ? acende : toca;
      for (const c of comodos) {
        if (!visiveis.has(c.id)) continue;
        const item = c.itens.find((i) => contem(t, sem(i.alexa_nome || i.nome)));
        if (item ? true : geralDaLinha || contem(t, sem(c.nome))) (item && tipoDoAparelho(item) !== "luz" ? toca : sao).add(c.id);
      }
    }
    if (!acende.size && !apaga.size && !toca.size) for (const c of comodos) if (visiveis.has(c.id) && contem(sem(nome), sem(c.nome))) toca.add(c.id);
    for (const k of acende) toca.delete(k);
    for (const k of apaga) { toca.delete(k); acende.delete(k); }
    return { acende: [...acende], apaga: [...apaga], toca: [...toca] };
  };
  const conta = (passos) => { const l = passos.filter((p) => !SEGURANCA.test(sem(p))); return l.length > 4 ? `${l.slice(0, 4).join(" · ")} · e mais ${l.length - 4}` : l.join(" · "); };
  const colocar = (texto, faz, r) => {
    const so = new Set([...r.acende, ...r.apaga, ...r.toca]), alvo = so.size === 1 ? salas.find((s) => so.has(s.id)) : null;
    (alvo ?? casa).frases.push({ texto, faz, ...r });
  };
  if (alexa) {
    for (const r of b.partes.rotinas) {
      if (/\b(deslig|desativ|inativ)/.test(sem(r.situacao))) continue;
      const ditas = linhas(r.frases), passos = linhas(r.acoes);
      if (SEGURANCA.test(sem(`${r.nome} ${r.frases}`)) || ABRE_A_CASA.test(sem(r.acoes))) { fora.push(r.nome); continue; }
      if (!ditas.length) { if (r.gatilho && !/\bvoz\b/.test(sem(r.gatilho))) casa.sozinha.push({ nome: r.nome, quando: r.gatilho.replace(/\n/g, " "), faz: conta(passos) }); continue; }
      const efeito = reage(`${r.nome} ${r.frases}`, passos);
      for (const f of frases(ditas.map((x) => ({ texto: comPalavra(x, voz.palavra), escrita: true })))) colocar(f.texto, conta(passos), efeito);
    }
    for (const c of b.partes.cenas) {
      if (SEGURANCA.test(sem(c.nome)) || ABRE_A_CASA.test(sem(c.faz))) { fora.push(c.nome); continue; }
      const passos = linhas(c.faz), efeito = reage(c.nome, passos);
      for (const f of frases([{ texto: `${voz.palavra}, ligue ${c.nome}`, escrita: false }])) colocar(f.texto, conta(passos), efeito);
    }
  }
  const e = ficha.entrega ?? {};
  return { titulo: e.titulo || titulo, assistente: alexa ? "Alexa" : assist ? "Assist" : "", palavra: voz.palavra, sem_internet: ficha.modo !== "Alexa nativa", comodos: salas, casa, fundo: e.fundo || "",
    entregue_em: ficha.etapa === ACEITA ? e.entregue_em || "" : "", garantia_ate: ficha.etapa === ACEITA ? garantiaAte(e.entregue_em) : "", com_seguranca: fora.length > 0, fora, a_confirmar: aConfirmar };
}
/** O que sai pelo link: sem a lista do que ficou de fora nem o que ainda falta falar na casa. */
export const guiaPublico = ({ fora: _f, a_confirmar: _a, ...g }) => g;
export const totalDeFrases = (g) => [...g.comodos, g.casa].reduce((n, c) => n + c.frases.length + c.itens.reduce((m, i) => m + i.frases.length, 0), 0);

/** Como falar e o que fazer quando nao responde. So o que vale para esta casa. */
export function instrucoesDoGuia(g) {
  if (!g.assistente) return ["Use o painel da casa no celular ou no tablet: escolha o ambiente e toque no equipamento.", "O interruptor da parede continua funcionando.", "O painel da casa funciona mesmo sem internet.", "Algo não responde? Chame a VOICE e diga o nome do equipamento."];
  return [`Diga “${g.palavra}”, espere a luz do aparelho acender e fale a frase como está escrita.`, "Se ela não entender, repita devagar, com o nome exato.", "O interruptor da parede continua funcionando.",
    g.assistente === "Alexa" ? `A Alexa precisa de internet. Sem internet, use o interruptor${g.sem_internet ? " ou o painel da casa" : ""}.` : "A voz e o painel da casa funcionam mesmo sem internet.",
    "Não troque os nomes no aplicativo: as frases deixam de funcionar. Quer mudar? Chame a VOICE.", "Algo não responde? Chame a VOICE e diga o nome do equipamento."];
}
export const AVISO_SEGURANCA = "Portão, fechadura, alarme e câmeras ficam fora deste guia, por segurança. A VOICE explica pessoalmente.";

/** Guia em texto (vai no kit do painel do morador): o mesmo conteudo do link. */
export function guiaDoMorador(titulo, ficha) {
  const g = guiaDaCasa({ titulo, ficha }), L = [`# Guia da casa: ${g.titulo}`, "", ...instrucoesDoGuia(g).map((x) => `- ${x}`), ""];
  const frase = (f) => `- “${f.texto}”${f.faz ? `: ${f.faz}` : ""}`;
  for (const c of g.comodos) if (c.itens.length || c.frases.length) L.push(`## ${c.nome}`, ...c.itens.map((i) => `- **${i.nome}**${i.frases.length ? `: ${i.frases.map((f) => `“${f.texto}”`).join(" · ")}` : ""}`), ...c.frases.map(frase), "");
  if (g.casa.itens.length || g.casa.frases.length) L.push("## Casa toda", ...g.casa.itens.map((i) => `- **${i.nome}**: ${i.frases.map((f) => `“${f.texto}”`).join(" · ")}`), ...g.casa.frases.map(frase), "");
  if (g.casa.sozinha.length) L.push("## A casa faz sozinha", ...g.casa.sozinha.map((s) => `- **${s.nome}**: ${s.quando}${s.faz ? ` (${s.faz})` : ""}`), "");
  if (!g.comodos.length) L.push("Ainda não há equipamentos com ambiente definido.", "");
  if (g.com_seguranca) L.push(AVISO_SEGURANCA, "");
  L.push("## Fale com a VOICE", `- Telefone e WhatsApp: ${CONTATO_VOICE.telefone}`, `- Garantia de ${GARANTIA_MESES} meses a partir da entrega.`);
  return `${L.join("\n")}\n`;
}

/** O que olhar antes de entregar: o que vale em todo ambiente e, em cada um, só o que é dele. */
export const CONFERIR_SEMPRE = "Em cada ambiente: diga as frases do guia, teste o interruptor da parede e veja se nenhuma luz ficou de fora.";
export function conferirNoComodo(c) {
  const aparelhos = c.itens.filter((i) => i.tipo !== "grupo"), tem = (t) => aparelhos.some((i) => i.tipo === t);
  return [aparelhos.length === 1 ? "1 aparelho" : aparelhos.length ? `${aparelhos.length} aparelhos` : "só o interruptor da parede", tem("abre") ? "abrir e fechar até o fim" : null, tem("clima") ? "mudar a temperatura" : null, tem("midia") ? "mudar o volume" : null].filter(Boolean);
}
