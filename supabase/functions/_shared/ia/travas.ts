// TRAVAS CONTRA INVENCAO na hora de gravar (sem banco nem rede: testavel no Node). O modelo ja marcou um "evento" para um
// dia que ninguem disse, leu "8.200" como 8,20 e lancou aluguel como registro solto. Aqui, antes de executar, confere se o
// dia, a hora e o valor vieram da pessoa (ou de um e-mail/registro lido agora) e se a ferramenta e a certa. Devolve a
// orientacao para o modelo corrigir (ou perguntar so o que falta), ou null quando pode seguir.
import { numeroDigitado } from "../dominio/compras.js";
import { normalizar } from "./assuntos.ts";
import { numerosDe } from "./texto.ts";

const MESES = "janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
const PALAVRA: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900 };
const N_PALAVRA = Object.keys(PALAVRA).join("|");

// dia relativo (hoje, sexta, semana que vem...) e dia escrito (dia 31, 12/01, 5 de janeiro, ultimo dia do mes)
const RELATIVO = new RegExp(`\\b(hoje|amanha|ontem|segunda|terca|quarta|quinta|sexta|sabado|domingo|(?:semana|mes|ano) que vem|proxim[oa] (?:semana|mes|ano)|(?:comeco|inicio|meio) d[oe] mes|(?:quinto|decimo) dia|daqui a|em (?:\\d{1,3}|${N_PALAVRA}) dias?|natal|ano novo|carnaval|pascoa)\\b`);
const ULTIMO_DIA = /\b(ultimo dia|fim d[oe] (?:cada )?mes|final d[oe] (?:cada )?mes|dia (?:trinta e um|31))\b/;
const ESCRITO = new RegExp(`\\bdias? (?:\\d{1,2}|primeiro|${N_PALAVRA})\\b|\\b(?:\\d{1,2}o?|primeiro) dia\\b|\\b(?:\\d{1,2}o?|primeiro) de (?:${MESES})\\b|\\b(?:${MESES})\\b|\\b\\d{1,2} \\d{1,2} (?:20)?\\d{2}\\b|\\b20\\d{2} \\d{2} \\d{2}\\b`);
const DIA_CURTO = /\b\d{1,2}\/\d{1,2}\b/; // 12/01 no texto como foi escrito
const HORA = new RegExp(`(?<!\\b(?:de|por|durante|dura) )\\b\\d{1,2} ?(?:h|hs|hrs|horas?)(?:\\d{2})?\\b|\\b(?:as|das|pelas|para as|a partir das) (?:\\d{1,2}|${N_PALAVRA})\\b|\\bmeio ?dia\\b|\\bmeia ?noite\\b|\\b(?:de|da|pela|a) (?:manha|tarde|noite)\\b|\\bdia (?:todo|inteiro)\\b|\\bfim da tarde\\b|\\bdaqui a \\w+ (?:horas?|minutos?)\\b`);
const HORA_CURTA = /\b\d{1,2}:\d{2}\b/;

export const disseODia = (fala: string) => { const t = normalizar(fala); return RELATIVO.test(t) || ULTIMO_DIA.test(t) || ESCRITO.test(t) || DIA_CURTO.test(fala); };
export const disseAHora = (fala: string) => HORA.test(normalizar(fala)) || HORA_CURTA.test(fala);

/** Dias do mes ditos com numero ("dia 31", "todo dia cinco", "12/01", "5 de janeiro"); ultimo dia = 31. Vazio quando a fala e relativa ("sexta") ou nao diz. */
export function diasDitos(fala: string): number[] {
  const t = normalizar(fala), dias = new Set<number>();
  if (RELATIVO.test(t)) return [];
  if (ULTIMO_DIA.test(t)) dias.add(31);
  for (const m of t.matchAll(new RegExp(`\\bdias? ((?:\\d{1,2}|${N_PALAVRA}|primeiro)(?: e (?:\\d{1,2}|${N_PALAVRA}))*)`, "g"))) {
    const p = m[1].split(" e ").map((x) => x === "primeiro" ? 1 : /^\d/.test(x) ? Number(x) : PALAVRA[x]);
    for (const d of [...p, p.length > 1 && p[0] >= 20 && p[1] < 10 ? p[0] + p[1] : 0]) if (d >= 1 && d <= 31) dias.add(d); // "dia 5 e 20" e "dia trinta e um"
  }
  for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2}|primeiro)o? de (?:${MESES})\\b`, "g"))) dias.add(m[1] === "primeiro" ? 1 : Number(m[1]));
  for (const m of fala.matchAll(/\b(\d{1,2})\/\d{1,2}\b/g)) dias.add(Number(m[1]));
  return [...dias];
}

/** Valores que a PESSOA disse, lidos como se fala no Brasil: "8.200" e oito mil e duzentos; "2 mil e 500"; "dois mil e quinhentos". */
export function valoresDitos(fala: string): number[] {
  const t = String(fala ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").match(/\d+(?:[.,]\d+)*|[a-z]+/g) ?? [];
  // "8,200" tambem e milhar: dinheiro nao tem tres casas
  const numero = (x = "") => /^\d/.test(x) ? Number(/^\d{1,3}(,\d{3})+$/.test(x) ? x.replace(/,/g, "") : numeroDigitado(x)) : PALAVRA[x];
  const vezes = (x = "") => x === "mil" ? 1_000 : /^milh(ao|oes)$/.test(x) ? 1_000_000 : 0;
  const saida = new Set<number>();
  for (let i = 0; i < t.length;) {
    let k = i, total = 0, parte = 0, mult = Infinity, cabe = Infinity, liga = true; // cabe = o proximo numero tem de ser menor; liga = da para somar o proximo
    for (; k < t.length; k++) {
      const x = t[k], f = vezes(x), n = numero(x);
      if (f) { if (f >= mult) break; total += (parte || 1) * f; parte = 0; mult = f; cabe = 1_000; liga = true; }
      else if (x === "e") { if (k === i || !(numero(t[k + 1]) < cabe)) break; liga = true; }
      else if (Number.isFinite(n) && liga && n < cabe) { parte += n; cabe = /^\d/.test(x) ? 0 : n >= 100 ? 100 : n >= 20 ? 10 : 0; liga = false; }
      else break;
    }
    if (k > i && !(k === i + 1 && /^uma?$/.test(t[i]))) {
      const v = Math.round((total + parte) * 100) / 100;
      saida.add(v);
      if (/^rea(l|is)$/.test(t[k] ?? "") && t[k + 1] === "e" && /^centavos?$/.test(t[k + 3] ?? "")) saida.add(Math.round((v + numero(t[k + 2]) / 100) * 100) / 100);
    }
    i = Math.max(k, i + 1);
  }
  return [...saida];
}
const POR_EXTENSO = new RegExp(`\\b(?:mil|milhao|milhoes|${N_PALAVRA})\\b`);
/** Valor calculado a partir do que a pessoa disse ("aumenta 10%", "metade", "em 3 vezes"). */
const CALCULO = /%|\b(por cento|metade|dobro|parcel\w*|dividid\w*|vezes|\d+ ?x|cada|total|som(?:a|ar|ando|ado)|reajust\w*|aument\w*|subiu|desconto)\b/;

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const vazio = (v: unknown) => v === undefined || v === null || v === "";
/** A data (AAAA-MM-DD...) aparece no que foi lido agora, em qualquer um dos formatos usuais? */
function dataLida(data: unknown, lido: string) {
  const m = /^(20\d{2})-(\d{2})-(\d{2})/.exec(String(data ?? ""));
  return Boolean(m) && [`${m![1]}-${m![2]}-${m![3]}`, `${m![3]}/${m![2]}`].some((x) => lido.includes(x));
}
const COMPROMISSO = /^(?:reuniao|compromisso|visita|evento|encontro|almoco|call|videochamada)\b/;

/**
 * nome/args: a chamada do modelo. falas: o que a PESSOA escreveu nesta conversa. lido: texto dos e-mails, registros e
 * fichas lidos agora (a data ou o valor podem ter vindo de la). hoje: AAAA-MM-DD.
 */
export function travaDeInvencao(nome: string, args: Record<string, any>, o: { falas: string; lido?: string; hoje: string }): string | null {
  const lido = o.lido ?? "", a = args ?? {};
  const dia = (d: unknown) => disseODia(o.falas) || dataLida(d, lido);
  const hora = (d: unknown) => disseAHora(o.falas) || (Boolean(/T(\d{2}:\d{2})/.exec(String(d ?? ""))) && lido.includes(/T(\d{2}:\d{2})/.exec(String(d))![1]));
  const perguntar = (falta: string) => `nada foi gravado: a pessoa não disse ${falta}. NÃO invente nem use a data de hoje: responda perguntando só isso, em uma frase.`;
  /** O dia usado contradiz o dia que a pessoa disse? */
  const diaErrado = (d: number, ultimo = 31) => { const ditos = diasDitos(o.falas); return ditos.length && !ditos.includes(d) && !(d === ultimo && ditos.some((x) => x > ultimo)) ? `nada foi gravado: a pessoa disse ${ditos.map((x) => x === 31 ? "o último dia do mês (31)" : `dia ${x}`).join(" ou ")} e você usou dia ${d}. Chame de novo com o dia certo.` : null; };

  // agenda: so com o dia e a hora que a pessoa disse (para remarcar basta o que muda)
  if (["criar_evento", "agendar_visita"].includes(nome)) {
    const quando = a.inicio ?? a.data;
    const falta = [dia(quando) ? "" : "o dia", hora(a.inicio ?? (a.hora ? `T${a.hora}` : "")) ? "" : "a hora"].filter(Boolean).join(" nem ");
    if (falta) return perguntar(falta);
  }
  if (nome === "remarcar_evento" && !vazio(a.inicio) && a.cancelar !== true && !dia(a.inicio) && !hora(a.inicio)) return perguntar("para quando");
  if (nome === "criar_atividade" && !dia(a.data)) return perguntar("o dia");
  if (nome === "onboarding_cliente" && !vazio(a.visita_data) && !dia(a.visita_data)) return "nada foi gravado: a pessoa não disse o dia da visita. Chame de novo sem visita_data e visita_hora, e pergunte o dia no fim.";
  if (nome === "criar_registro") {
    const d = a.dados && typeof a.dados === "object" ? a.dados : {};
    if (a.tipo === "compromisso" || (a.tipo === "reuniao" && String(d.data_reuniao ?? "") >= o.hoje)) return "nada foi gravado: compromisso e reunião marcada vão para a AGENDA. Use criar_evento (ou agendar_visita) com o dia e a hora que a pessoa disse; se ela não disse, pergunte só isso.";
    if (a.setor === "financas" && a.tipo === "conta" && String(d.natureza ?? "A pagar") !== "A receber") return "nada foi gravado: conta a pagar não é registro (não entra na previsão de caixa). Use criar_conta_recorrente se ela se repete todo mês, ou criar_conta_a_pagar se é uma vez só.";
  }
  if (["criar_tarefa", "criar_demanda"].includes(nome) && COMPROMISSO.test(normalizar(a.titulo))) return "nada foi gravado: isso é um compromisso, vai para a AGENDA. Use criar_evento com o dia e a hora que a pessoa disse; se ela não disse, pergunte só isso.";

  // dinheiro: valor e vencimento ditos pela pessoa ou lidos agora
  if (["criar_conta_a_pagar", "criar_conta_recorrente", "atualizar_conta_recorrente", "lancar_avulso"].includes(nome)) {
    const dado = vazio(a.valor) ? a.total : a.valor; // no lancamento avulso pode vir o total
    if (nome === "lancar_avulso" && vazio(dado)) return perguntar("o valor");
    if (!vazio(dado)) {
      const v = Number(numeroDigitado(dado)), ditos = valoresDitos(o.falas), t = normalizar(o.falas), bate = (x: number) => Math.abs(x - v) < 0.01;
      if (![...ditos, ...numerosDe(lido)].some(bate)) {
        if (!Number.isFinite(v) || !ditos.length) return perguntar("o valor");
        // valor calculado ou dito de um jeito que o leitor nao entende: segue, menos quando a virgula saiu do lugar (8.200 lido como 8,20)
        const virgula = ditos.find((x) => Math.abs(x - v * 1_000) < 0.01 || Math.abs(x - v / 1_000) < 0.01);
        if (virgula || !(POR_EXTENSO.test(t) || CALCULO.test(o.falas.toLowerCase()) || CALCULO.test(t))) return `nada foi gravado: você usou ${brl(v)}, mas a pessoa disse ${(ditos.filter((x) => !diasDitos(o.falas).includes(x)).length ? ditos.filter((x) => !diasDitos(o.falas).includes(x)) : ditos).map(brl).join(" e ")} (em português, 8.200 é oito mil e duzentos). Chame de novo com o valor certo${virgula ? `: ${virgula.toFixed(2)}` : ""}.`;
      }
    }
    if (nome === "criar_conta_a_pagar" || nome === "lancar_avulso") {
      if (!dia(a.vencimento)) return perguntar("o vencimento");
      const [ano, mes, d] = String(a.vencimento ?? "").slice(0, 10).split("-").map(Number);
      const e = dataLida(a.vencimento, lido) || !d ? null : diaErrado(d, new Date(Date.UTC(ano, mes, 0)).getUTCDate());
      if (e) return e;
    } else if (nome === "criar_conta_recorrente" && !/\bvenc/i.test(lido)) {
      if (!disseODia(o.falas)) return perguntar("o dia do vencimento");
      const e = /^\d{1,2}$/.test(String(a.dia_vencimento ?? "")) ? diaErrado(Number(a.dia_vencimento)) : null;
      if (e) return e;
    }
  }
  return null;
}
