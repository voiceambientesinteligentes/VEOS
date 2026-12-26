// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/casa_backup.js - nao editar a mao.
// BACKUP DA CASA (25/12/2026): tudo o que e preciso para refazer a casa se a conta da Alexa cair. Guarda os DOIS lados e o
// cruzamento: o que esta na Alexa (rotinas, grupos, cenas, Echos, skills) e o que esta na central (Home Assistant, Smart
// Life...), aparelho por aparelho. A Amazon nao exporta nem importa nada: refazer e seguir o roteiro gerado aqui.
// Regra da skill backup-alexa-home-assistant: so e "completo" quando TODA parte foi lida ate o fim e TODO aparelho tem par.
// Fica dentro da ficha da instalacao (ficha.backup e ficha.migracao): cada mudanca vira revisao e nada se perde.
// Sem E/S: usado pela tela, pela API (copia em _shared/dominio), pela IA e pelo MCP.

import { noMeio } from "./texto.js";

const NATIVA = "Alexa nativa";
const L = 2000; // texto longo (acoes, frases, membros)

/** Cada parte do backup. campos = [chave, rotulo, limite, linhas]. O primeiro campo e sempre o nome. */
export const PARTES = [
  { id: "rotinas", nome: "Rotinas", lado: "alexa", max: 200, onde: "App Alexa: Mais > Rotinas (abra cada uma)", campos: [["nome", "Nome da rotina", 160], ["gatilho", "Quando acontece", 300], ["frases", "Frases de voz", L, 2], ["acoes", "O que ela faz, na ordem", L, 4], ["echo", "Echo que responde", 160], ["situacao", "Situação (ativa, desligada...)", 160]] },
  { id: "grupos", nome: "Grupos (cômodos)", lado: "alexa", max: 100, onde: "App Alexa: Dispositivos > Ver tudo", campos: [["nome", "Nome do grupo", 160], ["echos", "Echos do grupo", 500], ["dispositivos", "Aparelhos do grupo", L, 3], ["altofalante", "Alto-falante preferido", 160]] },
  { id: "cenas", nome: "Cenas", lado: "alexa", max: 300, onde: "App Alexa: fim da aba Dispositivos > Ver todas as cenas (não toque nelas)", campos: [["nome", "Nome da cena", 160], ["origem", "De onde vem (skill ou central)", 160], ["faz", "O que ela faz", 500, 2]] },
  { id: "altofalantes", nome: "Grupos de alto-falantes", lado: "alexa", max: 50, onde: "App Alexa: fim da lista de grupos", campos: [["nome", "Nome", 160], ["membros", "Echos que fazem parte", L, 2]] },
  { id: "echos", nome: "Echos", lado: "alexa", max: 100, onde: "App Alexa: Dispositivos > Echo e Alexa", campos: [["nome", "Nome do Echo", 160], ["ambiente", "Ambiente", 80], ["modelo", "Modelo", 120], ["ajustes", "Ajustes (palavra de ativação, volume, não perturbe, endereço)", 500, 2], ["situacao", "Situação", 160]] },
  { id: "skills", nome: "Skills e logins", lado: "alexa", max: 100, onde: "App Alexa: Mais > Skills e jogos > fim da página > Suas skills", campos: [["nome", "Nome da skill", 160], ["conta", "Com qual login foi vinculada (nunca a senha)", 200], ["uso", "Para que serve", 200], ["situacao", "Situação (ativada, pede atenção...)", 160]] },
  { id: "central", nome: "Cenas e automações da central", lado: "central", max: 500, onde: "Home Assistant: Configurações > Automações e cenas. Smart Life: aba Cena", campos: [["nome", "Nome", 160], ["tipo", "Tipo (cena, script, automação)", 80], ["onde", "Onde está (Home Assistant, Smart Life...)", 120], ["entidade", "Código na central (ex.: scene.cinema)", 160], ["faz", "O que faz", L, 3]] },
];
const PARTE = new Map(PARTES.map((p) => [p.id, p]));
/** Dados da conta e da leitura. [chave, rotulo, limite, dica]. */
export const CAMPOS_BACKUP = [
  ["conta", "Conta da Alexa (e-mail)", 200], ["titular", "Titular da conta", 160], ["senha_onde", "Onde a senha está guardada", 200, "Escreva só o lugar. Nunca a senha."],
  ["central", "Central ou aplicativo da programação", 200, "Ex.: Home Assistant, Smart Life."], ["central_endereco", "Endereço da central", 200], ["central_backup_em", "Data do último backup da central", 10],
  ["feito_em", "Data em que a Alexa foi lida", 10], ["por", "Quem leu", 120], ["total_alexa", "Quantos aparelhos aparecem na Alexa", 6], ["faltou", "O que ficou de fora", 1000],
];
const DATAS = new Set(["central_backup_em", "feito_em"]);
export const BACKUP_VALE_DIAS = 180; // depois disso o VEOS sugere reler a casa (so aviso)

const txt = (v, max) => String(v ?? "").trim().slice(0, max);
const sem = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const uid = () => globalThis.crypto.randomUUID().slice(0, 13);
const UID_RE = /^[A-Za-z0-9-]{6,40}$/, DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const lista = (v) => (Array.isArray(v) ? v.map((x) => String(x ?? "").trim()).filter(Boolean).join("\n") : v);

export const linhaVazia = (parte) => ({ uid: uid(), ...Object.fromEntries(PARTE.get(parte).campos.map(([k]) => [k, ""])) });
export const backupVazio = () => ({ ...Object.fromEntries(CAMPOS_BACKUP.map(([k]) => [k, ""])), usa_alexa: false, partes: Object.fromEntries(PARTES.map((p) => [p.id, []])), lidas: {}, contas_anteriores: [] });

/** Limpa e limita. Nunca recusa: o que nao cabe e cortado, linha sem nome sai. */
export function normalizarBackup(e) {
  if (!e || typeof e !== "object" || Array.isArray(e)) return null;
  const b = backupVazio();
  for (const [k, , max] of CAMPOS_BACKUP) b[k] = txt(e[k], max);
  for (const k of DATAS) { const br = b[k].match(/^(\d{2})\/(\d{2})\/(\d{4})$/); if (br) b[k] = `${br[3]}-${br[2]}-${br[1]}`; if (!DATA_RE.test(b[k])) b[k] = ""; }
  b.total_alexa = String(e.total_alexa ?? "").replace(/\D/g, "").slice(0, 6);
  b.usa_alexa = e.usa_alexa === true;
  for (const p of PARTES) {
    const usados = new Set();
    for (const bruto of (Array.isArray(e.partes?.[p.id]) ? e.partes[p.id] : []).slice(0, p.max)) {
      const l = Object.fromEntries(p.campos.map(([k, , max]) => [k, txt(lista(bruto?.[k]), max)]));
      if (!l.nome) continue;
      l.uid = UID_RE.test(bruto?.uid ?? "") && !usados.has(bruto.uid) ? bruto.uid : uid();
      usados.add(l.uid);
      b.partes[p.id].push(l);
    }
    if (DATA_RE.test(String(e.lidas?.[p.id] ?? ""))) b.lidas[p.id] = e.lidas[p.id];
  }
  b.contas_anteriores = (Array.isArray(e.contas_anteriores) ? e.contas_anteriores : []).slice(-20).map((c) => ({ conta: txt(c?.conta, 200), ate: DATA_RE.test(String(c?.ate ?? "")) ? c.ate : "" })).filter((c) => c.conta);
  return b;
}
export const backupTemDados = (b) => Boolean(b) && (b.usa_alexa || CAMPOS_BACKUP.some(([k]) => b[k]) || PARTES.some((p) => b.partes[p.id].length || b.lidas[p.id]) || b.contas_anteriores.length > 0);
/** Migracao em andamento: conta nova e o que ja foi refeito. */
export function normalizarMigracao(e) {
  if (!e || typeof e !== "object" || Array.isArray(e)) return null;
  const feitos = {};
  for (const [k, v] of Object.entries(e.feitos ?? {}).slice(0, 2000)) if (/^[a-z]+(:[A-Za-z0-9-]{1,40})?$/.test(k)) feitos[k] = { em: txt(v?.em, 10), por: txt(v?.por, 80) };
  return { conta_nova: txt(e.conta_nova, 200), iniciada_em: DATA_RE.test(String(e.iniciada_em ?? "")) ? e.iniciada_em : "", por: txt(e.por, 80), feitos };
}

export const naAlexa = (i) => Boolean(i.alexa_nome);
/** O aparelho esta ligado a algo que se sabe refazer? Confirmado na central, ou so no aplicativo de origem com o nome de la. */
export const parResolvido = (i) => i.par === "confirmado" || (i.par === "fora" && Boolean(i.origem && i.origem_nome));
/** O par so vale com os dois lados: confirmado exige o nome na Alexa e o codigo da central; fora exige o aplicativo e o nome la. */
export const ajustarPar = (i) => i.par === "confirmado" && !(i.entidade && i.alexa_nome) ? "provavel" : i.par === "fora" && !(i.origem && i.origem_nome) ? "sem_par" : i.par;
export const usaAlexa = (ficha) => ficha.modo === NATIVA || ficha.backup?.usa_alexa === true || Boolean(ficha.backup?.conta) || (ficha.itens ?? []).some(naAlexa);

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
/** Situacao do backup em linguagem simples. estado: "sem" | "incompleto" | "completo". */
export function situacaoDoBackup(ficha, arquivos = []) {
  const b = ficha.backup ?? backupVazio(), alexa = usaAlexa(ficha), itens = ficha.itens ?? [], daAlexa = itens.filter(naAlexa), faltas = [];
  const partes = PARTES.filter((p) => alexa || p.lado === "central").map((p) => ({ id: p.id, nome: p.nome, lado: p.lado, quantos: b.partes?.[p.id]?.length ?? 0, lida: Boolean(b.lidas?.[p.id]) }));
  const abertos = daAlexa.filter((i) => !parResolvido(i)), total = Number(b.total_alexa) || 0;
  if (alexa && !b.conta) faltas.push("anotar o e-mail da conta da Alexa");
  if (alexa && b.conta && !b.senha_onde) faltas.push("anotar onde a senha está guardada");
  const naoLidas = partes.filter((p) => !p.lida);
  if (naoLidas.length) faltas.push(`conferir até o fim: ${naoLidas.map((p) => noMeio(p.nome)).join(", ")}`);
  if (alexa && !total) faltas.push("contar quantos aparelhos aparecem na Alexa");
  if (alexa && total > daAlexa.length) faltas.push(`cadastrar ${plural(total - daAlexa.length, "aparelho que está na Alexa e não está aqui", "aparelhos que estão na Alexa e não estão aqui")}`);
  if (abertos.length) faltas.push(`achar o par de ${plural(abertos.length, "aparelho", "aparelhos")} (nome na Alexa × central)`);
  const temHA = ficha.modo !== NATIVA || /home\s*assistant/i.test(`${b.central} ${ficha.plataforma ?? ""}`);
  if (temHA && !arquivos.some((a) => a.tipo === "Backup" && !a.detalhe?.arquivado)) faltas.push("anexar o arquivo de backup da central");
  const comecou = Boolean(b.conta || b.feito_em || partes.some((p) => p.quantos || p.lida) || daAlexa.length || (temHA && arquivos.some((a) => a.tipo === "Backup")));
  return { estado: !comecou ? "sem" : faltas.length ? "incompleto" : "completo", faltas, partes, usa_alexa: alexa, aparelhos: daAlexa.length, com_par: daAlexa.length - abertos.length, total_na_alexa: total || null, feito_em: b.feito_em || null };
}
/** Dias desde a leitura; null = nunca. */
export function idadeDoBackup(ficha, hoje) {
  const d = ficha.backup?.feito_em;
  return d ? Math.max(0, Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${d}T12:00:00Z`)) / 86_400_000)) : null;
}

/** Junta o que chegou (pela conversa ou pela skill) no que ja existe: mesmo nome atualiza, nome novo entra, o resto fica. */
export function juntarParte(atual, novas, parte) {
  const p = PARTE.get(parte);
  if (!p) throw new Error(`parte do backup desconhecida: ${parte} (use ${PARTES.map((x) => x.id).join(", ")})`);
  const linhas = (atual ?? []).map((l) => ({ ...l }));
  let mudou = 0;
  for (const bruta of novas ?? []) {
    const n = typeof bruta === "string" ? { nome: bruta } : bruta, nome = txt(n?.nome, 160);
    if (!nome) continue;
    let l = linhas.find((x) => sem(x.nome) === sem(nome) && (parte !== "central" || !n.onde || !x.onde || sem(x.onde) === sem(n.onde)));
    if (!l) { l = linhaVazia(parte); l.nome = nome; linhas.push(l); mudou++; }
    for (const [k, , max] of p.campos) {
      if (k === "nome" || n[k] === undefined || n[k] === null) continue; // o nome fica como foi lido na Alexa
      const v = txt(lista(n[k]), max);
      if (v && v !== l[k]) { l[k] = v; mudou++; }
    }
  }
  return { linhas, mudou };
}

const dica = (...xs) => xs.filter(Boolean).join(" · ");
/** Roteiro para refazer a casa em outra conta, na ordem que funciona. Cada passo tem um id estavel (o que ja foi feito nao se perde). */
export function roteiroDeMigracao(ficha) {
  const b = ficha.backup ?? backupVazio(), itens = (ficha.itens ?? []).filter(naAlexa), p = b.partes ?? {}, passos = (x, f) => (x ?? []).map(f);
  const deOnde = (i) => i.entidade_nome || i.entidade || i.origem_nome || "";
  const fases = [
    { id: "conta", nome: "1. Conta nova", quem: "pessoa", passos: [{ id: "conta", texto: "Criar ou abrir a conta nova no aplicativo Alexa", detalhe: "A pessoa digita a senha e o código do SMS." }, { id: "central", texto: `Deixar ${b.central || "a central"} ligada e na conta certa`, detalhe: dica(b.central_endereco) }] },
    { id: "echos", nome: "2. Echos", quem: "pessoa", passos: passos(p.echos, (e) => ({ id: `echo:${e.uid}`, texto: `Colocar "${e.nome}" na conta nova e no Wi-Fi`, detalhe: dica(e.ambiente, e.ajustes) })) },
    { id: "skills", nome: "3. Skills e logins", quem: "pessoa", passos: passos(p.skills, (s) => ({ id: `skill:${s.uid}`, texto: `Ativar e vincular a skill ${s.nome}`, detalhe: dica(s.conta && `login: ${s.conta}`, s.uso) })) },
    { id: "descoberta", nome: "4. Descobrir os aparelhos", quem: "claude", passos: itens.length ? [{ id: "descobrir", texto: "Mandar a Alexa procurar dispositivos e esperar terminar", detalhe: `Devem aparecer ${b.total_alexa || itens.length}.` }] : [] },
    { id: "nomes", nome: "5. Deixar cada nome igual", quem: "claude", passos: itens.map((i) => ({ id: `nome:${i.uid}`, texto: deOnde(i) && deOnde(i) !== i.alexa_nome ? `Renomear "${deOnde(i)}" para "${i.alexa_nome}"` : `Conferir "${i.alexa_nome}"`, detalhe: dica(i.ambiente, i.canal && `tecla ${i.canal}`, i.entidade, i.origem, i.alexa_comando && `“${i.alexa_comando}”`, parResolvido(i) ? "" : "par não confirmado: conferir antes") })) },
    { id: "grupos", nome: "6. Grupos", quem: "claude", passos: passos(p.grupos, (g) => ({ id: `grupo:${g.uid}`, texto: `Criar o grupo "${g.nome}"`, detalhe: dica(g.echos && `Echos: ${g.echos}`, g.dispositivos && `aparelhos: ${g.dispositivos}`, g.altofalante && `alto-falante: ${g.altofalante}`) })) },
    { id: "altofalantes", nome: "7. Grupos de alto-falantes", quem: "claude", passos: passos(p.altofalantes, (g) => ({ id: `som:${g.uid}`, texto: `Criar "${g.nome}"`, detalhe: g.membros })) },
    { id: "cenas", nome: "8. Cenas", quem: "claude", passos: passos(p.cenas, (c) => ({ id: `cena:${c.uid}`, texto: `Conferir se a cena "${c.nome}" apareceu`, detalhe: dica(c.origem && `vem de ${c.origem}`, c.faz) })) },
    { id: "rotinas", nome: "9. Rotinas", quem: "claude", passos: passos(p.rotinas, (r) => ({ id: `rotina:${r.uid}`, texto: `Refazer a rotina "${r.nome}"`, detalhe: [r.gatilho && `Quando: ${r.gatilho}`, r.frases && `Frases: ${r.frases}`, r.acoes && `Ações: ${r.acoes}`, r.echo && `Echo: ${r.echo}`].filter(Boolean).join("\n") })) },
    { id: "conferir", nome: "10. Conferir", quem: "pessoa", passos: [{ id: "totais", texto: "Comparar os totais com este backup, item por item", detalhe: `${itens.length} aparelhos, ${p.grupos?.length ?? 0} grupos, ${p.cenas?.length ?? 0} cenas, ${p.rotinas?.length ?? 0} rotinas.` }, { id: "voz", texto: "Testar uma frase por ambiente", detalhe: "Portão, alarme, fechadura e blackout só com a pessoa autorizando na hora." }] },
  ].filter((f) => f.passos.length);
  fases.forEach((f, k) => { f.nome = f.nome.replace(/^\d+/, k + 1); }); // casa sem cenas nao pula numero
  const feitos = ficha.migracao?.feitos ?? {};
  for (const f of fases) for (const x of f.passos) x.feito = Boolean(feitos[x.id]);
  const todos = fases.flatMap((f) => f.passos);
  return { fases, feitos: todos.filter((x) => x.feito).length, total: todos.length, conta_atual: b.conta || null, conta_nova: ficha.migracao?.conta_nova || null };
}
/** Fecha a troca: a conta nova vira a atual e a antiga fica no historico. */
export function concluirMigracao(ficha, hoje) {
  const nova = ficha.migracao?.conta_nova;
  if (!nova) throw new Error("diga qual é a conta nova antes de concluir");
  const b = normalizarBackup(ficha.backup ?? {});
  if (b.conta) b.contas_anteriores.push({ conta: b.conta, ate: hoje });
  return { ...ficha, backup: { ...b, conta: nova }, migracao: null };
}

// ---- documento para guardar fora do VEOS ou imprimir
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]);
const dia = (d) => (DATA_RE.test(String(d ?? "")) ? d.split("-").reverse().join("/") : "");
const NOME_PAR = { confirmado: "Confirmado", provavel: "Provável", sem_par: "Sem par", fora: "Só no aplicativo de origem" };
export function documentoDoBackup({ titulo, cliente, ficha, arquivos = [], hoje }) {
  const b = ficha.backup ?? backupVazio(), s = situacaoDoBackup(ficha, arquivos), itens = (ficha.itens ?? []).filter((i) => i.alexa_nome || i.entidade);
  const tabela = (cab, linhas) => (linhas.length ? `<table><thead><tr>${cab.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${linhas.map((l) => `<tr>${l.map((c) => `<td>${esc(c).replace(/\n/g, "<br>")}</td>`).join("")}</tr>`).join("")}</tbody></table>` : "<p>Nada registrado.</p>");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Backup da casa: ${esc(titulo)}</title><style>body{font:14px/1.5 system-ui,sans-serif;color:#1d2530;max-width:1100px;margin:32px auto;padding:0 20px}h1{font-size:24px;margin:0 0 4px}h2{font-size:17px;margin:28px 0 8px}table{border-collapse:collapse;width:100%;font-size:12.5px}th,td{border:1px solid #cfd6de;padding:6px 8px;text-align:left;vertical-align:top}th{background:#eef2f6}.aviso{border-left:4px solid #c98a1b;padding:8px 14px;background:#fdf6e7}@media print{body{margin:0}tr{break-inside:avoid}}</style></head><body>
<h1>Backup da casa: ${esc(titulo)}</h1><p>${esc(cliente ?? "")}${hoje ? ` · gerado em ${dia(hoje)}` : ""}</p>
<p class="aviso"><strong>${s.estado === "completo" ? "Backup completo." : "Backup incompleto."}</strong> ${s.faltas.length ? `Falta: ${esc(s.faltas.join("; "))}.` : ""}</p>
<h2>Conta e central</h2>${tabela(["Dado", "Valor"], CAMPOS_BACKUP.filter(([k]) => b[k]).map(([k, r]) => [r, DATAS.has(k) ? dia(b[k]) : b[k]]))}
<h2>Aparelhos: Alexa × central (${s.com_par} de ${s.aparelhos} com par)</h2>${tabela(["Nome na Alexa", "Comando", "Nome na central", "Código (entity_id)", "Tecla", "Cômodo", "Origem", "Situação"], itens.map((i) => [i.alexa_nome, i.alexa_comando, i.entidade_nome || i.origem_nome, i.entidade, i.canal, i.ambiente, i.origem, NOME_PAR[i.par] ?? ""]))}
${PARTES.map((p) => `<h2>${esc(p.nome)}${b.lidas?.[p.id] ? "" : " (não conferido até o fim)"}</h2>${tabela(p.campos.map(([, r]) => r), (b.partes?.[p.id] ?? []).map((l) => p.campos.map(([k]) => l[k])))}`).join("\n")}
<h2>Como refazer em outra conta</h2><ol>${roteiroDeMigracao(ficha).fases.map((f) => `<li><strong>${esc(f.nome.replace(/^\d+\. /, ""))}</strong>: ${f.passos.length} ${f.passos.length === 1 ? "passo" : "passos"}</li>`).join("")}</ol><p>O passo a passo com cada nome está no VEOS, aba Backup da casa, em "Refazer em outra conta". Este documento não tem senhas.</p></body></html>`;
}
