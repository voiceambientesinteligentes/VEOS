// Validacao de registros dos setores contra o catalogo (tipos de campo, obrigatorios,
// estados, papeis). O servidor e a autoridade: o navegador so ajuda no preenchimento.
import { type Campo, type Exigencia, passaFiltros, type Registro, type Setor, type TipoRegistro } from "./motor.ts";

export class RegistroInvalido extends Error {}
/** Quem grava: o papel decide quem reabre estado final e quem grava estados de decisao. */
export type Contexto = { papel?: string; nome?: string; hoje?: string };

const MONEY_RE = /^\d{1,13}(\.\d{1,2})?$/;
const NUM_RE = /^-?\d{1,13}(\.\d{1,6})?$/;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const FONE_RE = /^[+\d ()-]{8,20}$/;
const LIMITE = { texto: 500, texto_longo: 5000 };

type Obj = Record<string, unknown>;
const vazio = (v: unknown) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");

function dataValida(v: unknown) {
  return typeof v === "string" && DATA_RE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
}

function campo(c: Campo, v: unknown, ctx: string): unknown {
  const erro = (m: string) => new RegistroInvalido(`${ctx}: ${m}`);
  switch (c.tipo) {
    case "texto":
    case "texto_longo": {
      if (typeof v !== "string") throw erro("texto esperado");
      const max = LIMITE[c.tipo as "texto" | "texto_longo"];
      if ([...v].length > max) throw erro(`no máximo ${max} caracteres`);
      return v.trim();
    }
    case "dinheiro":
      if (typeof v !== "string" || !MONEY_RE.test(v)) throw erro("valor em reais no formato 1234.56");
      return v;
    case "numero": {
      if (!(typeof v === "number" && Number.isFinite(v)) && !(typeof v === "string" && NUM_RE.test(v))) throw erro("número inválido");
      const n = Number(v);
      if (typeof c.min === "number" && n < c.min) throw erro(typeof c.max === "number" ? `de ${c.min} a ${c.max}` : `no mínimo ${c.min}`);
      if (typeof c.max === "number" && n > c.max) throw erro(typeof c.min === "number" ? `de ${c.min} a ${c.max}` : `no máximo ${c.max}`);
      return String(v);
    }
    case "data":
      if (!dataValida(v)) throw erro("data inválida (AAAA-MM-DD)");
      return v;
    case "opcao":
      if (typeof v !== "string" || !(c.opcoes ?? []).includes(v)) throw erro(`escolha uma das opções: ${(c.opcoes ?? []).join(", ")}`);
      return v;
    case "email":
      if (typeof v !== "string" || !EMAIL_RE.test(v.trim())) throw erro("e-mail inválido");
      return v.trim().toLowerCase();
    case "telefone":
      if (typeof v !== "string" || !FONE_RE.test(v.trim())) throw erro("telefone inválido");
      return v.trim();
    case "sim_nao":
      if (typeof v !== "boolean") throw erro("sim ou não");
      return v;
  }
  throw erro(`tipo de campo desconhecido ${c.tipo}`);
}

export function tipoDoSetor(setor: Setor, tipo: unknown): TipoRegistro {
  const t = setor.registros.find((r) => r.tipo === tipo);
  if (!t) throw new RegistroInvalido(`tipo de registro inexistente no setor ${setor.nome}: ${String(tipo)}`);
  return t;
}

/**
 * Normaliza uma criacao (existente = null) ou alteracao parcial de registro.
 * Retorna somente os campos que mudam: {titulo?, estado?, responsavel?, prazo?, valor?, dados?}.
 */
export function validarRegistro(setor: Setor, tipo: TipoRegistro, entrada: Obj, existente: Obj | null, ctx: Contexto = {}) {
  const criando = existente === null;
  const out: Obj = {};
  // motivo: so para a direcao reabrir um registro em estado final (fica no historico)
  const permitidos = ["titulo", "estado", "responsavel", "prazo", "valor", "dados", "motivo"];
  const extras = Object.keys(entrada).filter((k) => !permitidos.includes(k) && !["setor", "tipo"].includes(k));
  if (extras.length) throw new RegistroInvalido(`campos desconhecidos: ${extras.join(", ")}`);

  if (criando || "titulo" in entrada) {
    if (typeof entrada.titulo !== "string" || !entrada.titulo.trim() || [...entrada.titulo].length > 200) throw new RegistroInvalido("título: obrigatório, até 200 caracteres");
    out.titulo = entrada.titulo.trim();
  }
  const estadoAntes = criando ? null : (typeof existente?.estado === "string" ? existente.estado : null);
  const decide = tipo.decide;
  const decisor = !!decide && decide.papeis.includes(String(ctx.papel ?? ""));
  if (criando || "estado" in entrada) {
    const estado = entrada.estado ?? (criando ? tipo.estado_inicial : undefined);
    if (!tipo.estados.includes(String(estado))) throw new RegistroInvalido(`estado inválido; use: ${tipo.estados.join(", ")}`);
    out.estado = estado;
    // estado final so e reaberto pela direcao, com motivo
    if (estadoAntes && estado !== estadoAntes && (tipo.estados_finais ?? []).includes(estadoAntes)) {
      if (ctx.papel !== "direcao") throw new RegistroInvalido(`"${estadoAntes}" é estado final: só a direção reabre, informando o motivo`);
      const motivo = typeof entrada.motivo === "string" ? entrada.motivo.trim() : "";
      if ([...motivo].length < 5) throw new RegistroInvalido(`para tirar o registro de "${estadoAntes}" (estado final), informe o motivo`);
      out.motivo_reabertura = motivo.slice(0, 500);
    }
    // estados de decisao (ex.: aprovada/reprovada) so por quem decide
    if (decide && decide.estados.includes(String(estado)) && estado !== estadoAntes && !decisor) {
      throw new RegistroInvalido(`só ${decide.papeis.map((p) => (p === "direcao" ? "a direção" : p)).join(" ou ")} grava ${tipo.nome.toLowerCase()} como "${estado}"; registre como "${tipo.estado_inicial}"`);
    }
  }
  const papeis = [...setor.equipe.map((p) => p.papel), setor.sigla];
  if (criando || "responsavel" in entrada) {
    const r = vazio(entrada.responsavel) ? (criando ? tipo.responsavel ?? null : null) : entrada.responsavel;
    if (r !== null && !papeis.includes(String(r))) throw new RegistroInvalido(`responsável inválido; use: ${papeis.join(", ")}`);
    out.responsavel = r;
  }
  if ("prazo" in entrada) {
    if (!vazio(entrada.prazo) && !dataValida(entrada.prazo)) throw new RegistroInvalido("prazo: data inválida (AAAA-MM-DD)");
    out.prazo = vazio(entrada.prazo) ? null : entrada.prazo;
  }
  if ("valor" in entrada) {
    if (!vazio(entrada.valor) && !(typeof entrada.valor === "string" && MONEY_RE.test(entrada.valor))) throw new RegistroInvalido("valor: reais no formato 1234.56");
    out.valor = vazio(entrada.valor) ? null : entrada.valor;
  }

  const dadosAtuais = (existente?.dados as Obj) ?? {};
  const novos = (entrada.dados ?? {}) as Obj;
  if (typeof novos !== "object" || Array.isArray(novos)) throw new RegistroInvalido("dados: objeto esperado");
  const ids = new Set(tipo.campos.map((c) => c.id));
  const desconhecidos = Object.keys(novos).filter((k) => !ids.has(k));
  if (desconhecidos.length) throw new RegistroInvalido(`campos inexistentes em ${tipo.nome}: ${desconhecidos.join(", ")}`);
  const dados: Obj = { ...dadosAtuais };
  // autorizador e data da decisao: so quem decide grava (para os demais, o valor enviado e ignorado)
  const reservados = decide && !decisor ? [decide.campo_autorizador, decide.campo_data].filter(Boolean) as string[] : [];
  // campos so da direcao (ex.: quem revisou o material da campanha): para os demais, o valor enviado e ignorado
  if (ctx.papel !== "direcao") reservados.push(...tipo.campos.filter((c) => c.so_direcao).map((c) => c.id));
  for (const c of tipo.campos) {
    if (!(c.id in novos) || reservados.includes(c.id)) continue;
    const v = novos[c.id];
    if (vazio(v)) delete dados[c.id];
    else dados[c.id] = campo(c, v, c.rotulo || c.id);
  }
  let mudouDados = criando || "dados" in entrada;
  // campos derivados no servidor (ex.: classificacao NPS pela nota)
  for (const [alvo, d] of Object.entries(tipo.derivados ?? {})) {
    if (vazio(dados[d.de])) continue;
    const n = Number(dados[d.de]);
    const faixa = d.faixas.find((f) => n <= f.ate);
    if (faixa && dados[alvo] !== faixa.valor) { dados[alvo] = faixa.valor; mudouDados = true; }
  }
  const estadoFinal = String(out.estado ?? estadoAntes ?? "");
  const entrando = (e: string) => estadoFinal === e && (criando || estadoAntes !== e);
  // quem decide: o autorizador e quem esta logado (nao texto livre); a data, hoje se nao informada
  if (decide && decisor && decide.estados.includes(estadoFinal) && entrando(estadoFinal)) {
    if (decide.campo_autorizador && ctx.nome) { dados[decide.campo_autorizador] = ctx.nome.slice(0, 500); mudouDados = true; }
    if (decide.campo_data && vazio(dados[decide.campo_data])) { dados[decide.campo_data] = ctx.hoje ?? hojeSP(); mudouDados = true; }
  }
  for (const c of tipo.campos) if (c.obrigatorio && vazio(dados[c.id])) throw new RegistroInvalido(`${c.rotulo || c.id}: obrigatório`);
  // periodo: fim nao antes do inicio
  if (!vazio(dados.data_inicio) && !vazio(dados.data_fim) && String(dados.data_fim) < String(dados.data_inicio) && ("data_inicio" in novos || "data_fim" in novos)) {
    const rot = (id: string) => tipo.campos.find((c) => c.id === id)?.rotulo ?? id;
    throw new RegistroInvalido(`${rot("data_fim")}: não pode ser antes de ${rot("data_inicio").toLowerCase()}`);
  }
  // campos exigidos ao entrar no estado (ex.: perdida exige o motivo da perda)
  const exigidos = exigenciasDe(tipo, estadoFinal, { titulo: out.titulo ?? existente?.titulo, estado: estadoFinal, responsavel: out.responsavel ?? existente?.responsavel, prazo: out.prazo ?? existente?.prazo, valor: out.valor ?? existente?.valor, dados });
  for (const id of exigidos) {
    if (!vazio(dados[id])) continue;
    const apagou = !vazio(dadosAtuais[id]);
    if (entrando(estadoFinal) || apagou) throw new RegistroInvalido(`${tipo.campos.find((c) => c.id === id)?.rotulo ?? id}: obrigatório para o estado "${estadoFinal}"`);
  }
  if (mudouDados) out.dados = dados;
  return out;
}

const hojeSP = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

/** Campos que o estado exige para este registro (aplicando o "quando" de cada exigencia). */
export function exigenciasDe(tipo: TipoRegistro, estado: string, r: Obj): string[] {
  const lista: Exigencia[] = tipo.exige_por_estado?.[estado] ?? [];
  const reg = { ...r, dados: (r.dados as Obj) ?? {} } as unknown as Registro;
  return lista.flatMap((x) => (typeof x === "string" ? [x] : !x.quando || passaFiltros(reg, [x.quando]) ? [x.campo] : []));
}
