// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/backup_fluxos.js - nao editar a mao.
// BACKUP DA CASA pela conversa (IA do VEOS, Muse e a skill do Claude): ler o que falta, guardar os dois lados aos poucos e
// refazer a casa em outra conta da Alexa. Mesmas rotas da tela; nunca apaga: mesmo nome atualiza, nome novo entra.
import { ajustarPar, concluirMigracao, CAMPOS_BACKUP, juntarParte, normalizarBackup, parResolvido, PARTES, roteiroDeMigracao, situacaoDoBackup } from "./casa_backup.js";
import { hojeSP } from "./dia.js";
import { achar } from "./instalacao_fluxos.js";
import { itemVazio } from "./instalacao.js";
import { noMeio } from "./texto.js";

const sem = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const t = (v) => String(v ?? "").trim();
const CONTA = { conta: "conta_alexa", titular: "titular", senha_onde: "senha_guardada_em", central: "central", central_endereco: "endereco_da_central", central_backup_em: "backup_da_central_em", feito_em: "lida_em", por: "lida_por", total_alexa: "total_de_aparelhos_na_alexa", faltou: "ficou_de_fora" };
const NOME_PAR = { confirmado: "confirmado", provavel: "provável, falta testar", sem_par: "sem par", fora: "só no aplicativo de origem" };
const cab = (d, k) => ({ id: k.id, codigo: k.codigo, cliente: k.cliente?.nome, imovel: k.imovel?.nome, link: `#/instalacoes/${k.id}?aba=backup` });
const aparelho = (i) => ({ na_alexa: i.alexa_nome || undefined, nome: i.nome !== i.alexa_nome ? i.nome : undefined, comando: i.alexa_comando || undefined, comodo: i.ambiente, canal: i.canal || undefined, nome_na_central: i.entidade_nome || undefined, entidade: i.entidade || undefined, origem: i.origem || undefined, nome_na_origem: i.origem_nome || undefined, par: NOME_PAR[i.par] ?? "ainda não conferido" });

async function abrir(instalacao, chamar) {
  const a = await achar(instalacao, chamar);
  if (a.escolher) return { escolher: a.escolher };
  const d = await chamar("GET", `instalacoes/${a.id}`);
  return { d, k: d.instalacao, f: d.ficha };
}
const gravar = (k, f, chamar) => chamar("POST", `instalacoes/${k.id}`, { base: k.revisao, ficha: f });

/** Sem parte: situacao, conta e o que falta. Com parte: as linhas (ou "aparelhos" para a tabela Alexa x central; "sem_par" so os abertos). */
export async function verBackup({ instalacao, parte }, chamar) {
  const x = await abrir(instalacao, chamar);
  if (x.escolher) return x.escolher;
  const { d, k, f } = x, b = normalizarBackup(f.backup ?? {}), s = situacaoDoBackup(f, d.arquivos), p = t(parte).toLowerCase();
  if (p === "aparelhos" || p === "sem_par") { const l = f.itens.filter((i) => p === "aparelhos" ? i.alexa_nome || i.entidade : i.alexa_nome && !parResolvido(i)); return { ...cab(d, k), total: l.length, aparelhos: l.map(aparelho) }; }
  if (p) {
    if (!PARTES.some((q) => q.id === p)) throw new Error(`parte: ${PARTES.map((q) => q.id).join(", ")}, aparelhos ou sem_par`);
    return { ...cab(d, k), parte: p, conferida_em: b.lidas[p] ?? "não conferida até o fim", total: b.partes[p].length, linhas: b.partes[p].map(({ uid: _u, ...l }) => Object.fromEntries(Object.entries(l).filter(([, v]) => v))) };
  }
  return { ...cab(d, k), situacao: s.estado, falta: s.faltas, ...Object.fromEntries(CAMPOS_BACKUP.filter(([c]) => b[c]).map(([c]) => [CONTA[c], b[c]])), aparelhos_com_par: `${s.com_par} de ${s.aparelhos}`,
    partes: s.partes.map((q) => ({ parte: q.id, nome: q.nome, quantos: q.quantos, conferida: q.lida })), troca_de_conta: f.migracao ? { conta_nova: f.migracao.conta_nova, ...(({ feitos, total }) => ({ feitos, total }))(roteiroDeMigracao(f)) } : undefined,
    contas_anteriores: b.contas_anteriores.length ? b.contas_anteriores : undefined };
}

/** Guarda o que foi lido, aos poucos. conferidas = partes lidas ate o fim (com zero linhas quer dizer que nao tem). */
export async function guardarBackup(a, chamar) {
  const x = await abrir(a.instalacao, chamar);
  if (x.escolher) return x.escolher;
  const { k, f } = x, b = normalizarBackup(f.backup ?? {}), feito = [], avisos = [], hoje = hojeSP();
  for (const [campo, nome] of Object.entries(CONTA)) if (t(a[nome]) && t(a[nome]) !== b[campo]) { b[campo] = t(a[nome]); feito.push(nome.replace(/_/g, " ")); }
  for (const p of PARTES) {
    if (!Array.isArray(a[p.id])) continue;
    const { linhas, mudou } = juntarParte(b.partes[p.id], a[p.id], p.id);
    if (linhas.length > p.max) throw new Error(`${p.nome}: são no máximo ${p.max}`);
    b.partes[p.id] = linhas;
    if (mudou) feito.push(`${noMeio(p.nome)}: ${linhas.length} no total`);
  }
  let novos = 0, mudados = 0;
  for (const e of a.aparelhos ?? []) {
    const alexa = t(e.na_alexa), nome = alexa || t(e.nome), canal = sem(e.canal);
    if (!nome) continue;
    const mesmos = f.itens.filter((i) => sem(i.alexa_nome || i.nome) === sem(nome) || (alexa && !i.alexa_nome && sem(i.nome) === sem(alexa)));
    let i = mesmos.find((y) => sem(y.canal) === canal) ?? (mesmos.length === 1 && (!canal || !mesmos[0].canal) ? mesmos[0] : null);
    if (!i) { i = itemVazio({ nome: nome.slice(0, 80), ambiente: t(e.comodo) || "Definir ambiente" }); f.itens.push(i); novos++; }
    const antes = JSON.stringify(i);
    if (alexa) i.alexa_nome = alexa;
    for (const [de, para] of [["comodo", "ambiente"], ["comando", "alexa_comando"], ["canal", "canal"], ["nome_na_central", "entidade_nome"], ["origem", "origem"], ["nome_na_origem", "origem_nome"], ["modelo", "modelo"]]) if (t(e[de])) i[para] = t(e[de]);
    if (t(e.entidade)) {
      const ent = t(e.entidade), outro = f.itens.find((o) => o !== i && o.entidade === ent && (!o.canal || !i.canal || sem(o.canal) === sem(i.canal)));
      if (!/^[a-z_]+\.[a-z0-9_]+$/.test(ent)) avisos.push(`${nome}: "${ent}" não é um código da central (ex.: light.sala)`);
      else if (outro) avisos.push(`${nome}: ${ent} já está em ${outro.nome}; se são teclas do mesmo interruptor, informe o canal de cada uma`);
      else i.entidade = ent;
    }
    if (["confirmado", "provavel", "sem_par", "fora"].includes(e.par)) {
      i.par = ajustarPar({ ...i, par: e.par });
      if (i.par !== e.par) avisos.push(`${nome}: ficou como ${NOME_PAR[i.par]} (falta ${e.par === "fora" ? "o aplicativo de origem e o nome lá" : "o nome na Alexa ou o código da central"})`);
    }
    if (JSON.stringify(i) !== antes) mudados++;
  }
  if (novos) feito.push(`${novos} aparelho${novos > 1 ? "s novos" : " novo"}`);
  if (mudados > novos) feito.push(`${mudados - novos} aparelho${mudados - novos > 1 ? "s atualizados" : " atualizado"}`);
  for (const p of a.conferidas ?? []) { if (!PARTES.some((q) => q.id === p)) { avisos.push(`parte desconhecida: ${p}`); continue; } if (b.lidas[p] !== hoje) { b.lidas[p] = hoje; feito.push(`${p} conferida até o fim`); } }
  if (!feito.length) return { nada_mudou: true, avisos: avisos.length ? avisos : undefined };
  const alexa = PARTES.some((p) => p.lado === "alexa" && (a[p.id]?.length || a.conferidas?.includes(p.id))) || (a.aparelhos ?? []).some((e) => t(e.na_alexa));
  if (alexa) { b.usa_alexa = true; if (!t(a.lida_em)) b.feito_em = hoje; }
  f.backup = b;
  const r = await gravar(k, f, chamar), s = situacaoDoBackup(f, x.d.arquivos);
  return { ok: true, revisao: r.revisao, feito, avisos: avisos.length ? avisos : undefined, situacao: s.estado, falta: s.faltas, link: `#/instalacoes/${k.id}?aba=backup` };
}

/** Arruma a lista de aparelhos: renomear, juntar repetidos (o que fica recebe o que faltava) ou apagar. A revisao anterior guarda tudo. */
export async function arrumarAparelhos({ instalacao, renomear, juntar, apagar, motivo }, chamar) {
  const x = await abrir(instalacao, chamar);
  if (x.escolher) return x.escolher;
  const { k, f } = x, feito = [], avisos = [];
  const um = (nome, canal) => {
    const n = sem(nome), l = f.itens.filter((i) => [i.uid, i.nome, i.alexa_nome, i.identificador, i.entidade].some((v) => v && sem(v) === n) && (!t(canal) || sem(i.canal) === sem(canal)));
    if (l.length === 1) return l[0];
    avisos.push(l.length ? `${nome}: há ${l.length} com esse nome; diga também o canal ou use o código da central` : `${nome}: não encontrado`);
    return null;
  };
  const nomeDe = (i) => i.alexa_nome || i.nome;
  for (const r of renomear ?? []) {
    const i = um(r.de, r.canal), para = t(r.para).slice(0, 80);
    if (!i || !para) continue;
    const antes = nomeDe(i);
    if (i.nome === i.alexa_nome || !i.alexa_nome) i.nome = para;
    if (i.alexa_nome) i.alexa_nome = para;
    feito.push(`${antes} agora é ${para}`);
  }
  for (const j of juntar ?? []) {
    const fica = um(j.fica, j.canal_fica), sai = um(j.sai, j.canal_sai);
    if (!fica || !sai) continue;
    if (fica === sai) { avisos.push(`${j.fica}: é o mesmo aparelho`); continue; }
    for (const [c, v] of Object.entries(sai)) if (!["uid", "nome", "alexa_nome", "par"].includes(c) && v && !fica[c]) fica[c] = v;
    if (fica.ambiente === "Definir ambiente" && sai.ambiente) fica.ambiente = sai.ambiente;
    fica.par = ajustarPar({ ...fica, par: fica.par || sai.par });
    f.itens = f.itens.filter((i) => i !== sai);
    feito.push(`${nomeDe(sai)} juntado em ${nomeDe(fica)}`);
  }
  for (const a of apagar ?? []) {
    const i = um(a);
    if (!i) continue;
    f.itens = f.itens.filter((y) => y !== i);
    feito.push(`${nomeDe(i)} apagado`);
  }
  if (!feito.length) return { nada_mudou: true, avisos };
  const r = await chamar("POST", `instalacoes/${k.id}`, { base: k.revisao, ficha: f, resumo: `${feito.join("; ")}${t(motivo) ? ` · ${t(motivo)}` : ""}`.slice(0, 300) });
  return { ok: true, revisao: r.revisao, feito, avisos: avisos.length ? avisos : undefined, total_de_aparelhos: f.itens.length, observacao: "a lista de antes continua guardada na revisão anterior", link: cab(x.d, k).link };
}

/** Roteiro para refazer a casa em outra conta. feitos/desfeitos = ids dos passos; concluir = a conta nova passa a valer. */
export async function migrarConta({ instalacao, conta_nova, feitos, desfeitos, fase, concluir }, chamar) {
  const x = await abrir(instalacao, chamar);
  if (x.escolher) return x.escolher;
  const { d, k } = x, hoje = hojeSP();
  let f = x.f, mudou = false;
  if (!f.backup) return { sem_backup: true, situacao: "Esta casa ainda não tem backup da Alexa. Faça o backup antes (veos_guardar_backup_alexa).", link: cab(d, k).link };
  if (t(conta_nova) || feitos?.length || desfeitos?.length) {
    const m = f.migracao ?? { conta_nova: "", iniciada_em: hoje, por: d.eu ?? "", feitos: {} }, validos = new Set(roteiroDeMigracao(f).fases.flatMap((y) => y.passos.map((p) => p.id)));
    if (t(conta_nova) && t(conta_nova) !== m.conta_nova) { m.conta_nova = t(conta_nova); mudou = true; }
    for (const id of feitos ?? []) if (validos.has(id) && !m.feitos[id]) { m.feitos[id] = { em: hoje, por: d.eu ?? "" }; mudou = true; }
    for (const id of desfeitos ?? []) if (m.feitos[id]) { delete m.feitos[id]; mudou = true; }
    f.migracao = m;
  }
  const r = roteiroDeMigracao(f), s = situacaoDoBackup(f, d.arquivos);
  if (concluir) {
    if (!f.migracao?.conta_nova) throw new Error("diga qual é a conta nova antes de concluir");
    if (r.feitos < r.total) return { ...cab(d, k), nao_concluida: true, falta: r.total - r.feitos, pergunta: `Ainda faltam ${r.total - r.feitos} passos. Marque os que já foram feitos antes de concluir.`, revisao: mudou ? (await gravar(k, f, chamar)).revisao : k.revisao };
    f = concluirMigracao(f, hoje); mudou = true;
  }
  if (mudou) await gravar(k, f, chamar);
  if (concluir) return { ...cab(d, k), concluida: true, conta_alexa: f.backup.conta, situacao: "Troca de conta concluída. A conta antiga ficou no histórico." };
  const vistas = r.fases.filter((y) => !t(fase) || y.id === t(fase));
  return { ...cab(d, k), conta_atual: r.conta_atual, conta_nova: r.conta_nova, feitos: r.feitos, total: r.total, aviso: s.estado === "completo" ? undefined : `O backup está incompleto: falta ${s.faltas.join("; ")}.`,
    fases: vistas.map((y) => { const abertos = y.passos.filter((p) => !p.feito); return { fase: y.id, nome: y.nome, quem_faz: y.quem === "pessoa" ? "a pessoa (senha, código, aparelho na mão)" : "o Claude, no aplicativo", feitos: y.passos.length - abertos.length, total: y.passos.length, proximos: abertos.slice(0, t(fase) ? 60 : 5).map(({ id, texto, detalhe }) => ({ id, texto, detalhe: detalhe || undefined })) }; }) };
}
