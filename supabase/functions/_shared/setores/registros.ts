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
      if (c.inteiro && !Number.isInteger(n)) throw erro("número inteiro (sem casas decimais)");
      if (typeof c.min === "number" && n < c.min) throw erro(typeof c.max === "number" ? `de ${c.min} a ${c.max}` : `no mínimo ${c.min}`);
      if (typeof c.max === "number" && n > c.max) throw erro(typeof c.min === "number" ? `de ${c.min} a ${c.max}` : `no máximo ${c.max}`);
      return c.inteiro ? String(n) : String(v);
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
  if (setor.id === "marketing" && tipo.tipo === "campanha") aprovacaoDoMaterial(dadosAtuais, novos, dados, ctx, criando);
  let mudouDados = criando || "dados" in entrada;
  // campos derivados no servidor (ex.: classificacao NPS pela nota): nunca gravados a mao. Sem a nota, a classificacao
  // sai (V15 de 23/12/2026: apagar a nota de um detrator e marcar "promotor" nao silencia mais o detrator)
  for (const [alvo, d] of Object.entries(tipo.derivados ?? {})) {
    if (vazio(dados[d.de])) {
      if (alvo in dados) { delete dados[alvo]; mudouDados = true; }
      continue;
    }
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
  // periodos: fim nao antes do inicio (pares do catalogo, ex.: admissao x fim do contrato, realizacao x validade;
  // sem a lista, data_inicio x data_fim). So confere quando a alteracao toca um dos dois.
  const rot = (id: string) => tipo.campos.find((c) => c.id === id)?.rotulo ?? id;
  for (const [ini, fim] of tipo.periodos ?? [["data_inicio", "data_fim"]]) {
    if (!vazio(dados[ini]) && !vazio(dados[fim]) && String(dados[fim]) < String(dados[ini]) && (ini in novos || fim in novos)) {
      throw new RegistroInvalido(`${rot(fim)}: não pode ser antes de ${rot(ini).toLowerCase()}`);
    }
  }
  // dias (ex.: ferias) cabem no periodo data_inicio..data_fim (dias corridos, contando os dois)
  if (tipo.campos.some((c) => c.id === "dias") && !vazio(dados.dias) && dataValida(dados.data_inicio) && dataValida(dados.data_fim) && ["dias", "data_inicio", "data_fim"].some((k) => k in novos)) {
    const corridos = Math.round((Date.parse(`${dados.data_fim}T00:00:00Z`) - Date.parse(`${dados.data_inicio}T00:00:00Z`)) / 86_400_000) + 1;
    if (corridos > 0 && Number(dados.dias) > corridos) throw new RegistroInvalido(`${rot("dias")}: no máximo ${corridos} (de ${String(dados.data_inicio).split("-").reverse().join("/")} a ${String(dados.data_fim).split("-").reverse().join("/")})`);
  }
  // campos exigidos ao entrar no estado (ex.: perdida exige o motivo da perda)
  const exigidos = exigenciasDe(tipo, estadoFinal, { titulo: out.titulo ?? existente?.titulo, estado: estadoFinal, responsavel: out.responsavel ?? existente?.responsavel, prazo: out.prazo ?? existente?.prazo, valor: out.valor ?? existente?.valor, dados });
  for (const id of exigidos) {
    if (!vazio(dados[id])) continue;
    const apagou = !vazio(dadosAtuais[id]);
    if (entrando(estadoFinal) || apagou) throw new RegistroInvalido(`${tipo.campos.find((c) => c.id === id)?.rotulo ?? id}: obrigatório para o estado "${estadoFinal}"`);
  }
  // registro que estava e continua em estado final (ex.: decisao aprovada, chamado fechado): o conteudo so muda pela
  // direcao, com motivo (fica no historico). Reabrir ja exige o motivo acima; reenviar os mesmos valores nao conta.
  const finalAntes = !!estadoAntes && (tipo.estados_finais ?? []).includes(estadoAntes);
  if (finalAntes && !out.motivo_reabertura && mudouConteudo(out, existente as Obj, mudouDados ? dados : null, dadosAtuais)) {
    if (ctx.papel !== "direcao") throw new RegistroInvalido(`"${estadoAntes}" é estado final: só a direção altera o registro, informando o motivo`);
    const motivo = typeof entrada.motivo === "string" ? entrada.motivo.trim() : "";
    if ([...motivo].length < 5) throw new RegistroInvalido(`para alterar um registro em "${estadoAntes}" (estado final), informe o motivo`);
    out.motivo_alteracao = motivo.slice(0, 500);
  }
  if (mudouDados) out.dados = dados;
  return out;
}

/** Texto canonico (chaves em ordem) para comparar dados antes x depois. */
function canonico(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonico).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v as Obj).sort().map((k) => `${JSON.stringify(k)}:${canonico((v as Obj)[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}
const centavosDe = (v: unknown) => (vazio(v) ? null : Math.round(Number(v) * 100));
/** A alteracao muda de fato titulo, responsavel, prazo, valor ou dados do registro existente? */
function mudouConteudo(out: Obj, existente: Obj, dados: Obj | null, dadosAtuais: Obj): boolean {
  const txt = (v: unknown) => (vazio(v) ? null : String(v));
  if ("titulo" in out && txt(out.titulo) !== txt(existente.titulo)) return true;
  if ("responsavel" in out && txt(out.responsavel) !== txt(existente.responsavel)) return true;
  if ("prazo" in out && txt(out.prazo) !== txt(existente.prazo)) return true;
  if ("valor" in out && centavosDe(out.valor) !== centavosDe(existente.valor)) return true;
  if (dados === null) return false;
  // preencher um campo que estava vazio e COMPLEMENTO (ex.: a regra viva pede o dado que faltou no negocio ganho);
  // so conta como alteracao trocar ou apagar um valor que ja existia
  return Object.keys(dadosAtuais).some((k) => !vazio(dadosAtuais[k]) && canonico(dados[k]) !== canonico(dadosAtuais[k]));
}

const hojeSP = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

// Aprovacao do material da campanha (V6 da varredura de 23/12/2026): UMA so aprovacao vale para o envio
// (dados.aprovacao_material {por, nome, em}, a mesma que POST /prospeccao/campanhas/:id/aprovar-material grava).
const MATERIAL_CAMPANHA = ["mensagem_central", "canais", "publico"];
const CAMPOS_APROVACAO = ["aprovacao_material", "material_revisado_por", "data_revisao_material"];
const igual = (a: unknown, b: unknown) => String(a ?? "").trim() === String(b ?? "").trim();
/**
 * - a direcao preenche "revisado por" e a data pelo formulario: grava tambem aprovacao_material (quem esta logado, agora);
 * - mudou o material (mensagem central, canais ou publico) sem uma nova aprovacao junto: a aprovacao cai (os tres campos),
 *   e o envio volta a exigir a direcao. Os demais papeis nao gravam os campos (so_direcao), entao nunca aprovam.
 */
export function aprovacaoDoMaterial(dadosAtuais: Obj, novos: Obj, dados: Obj, ctx: Contexto, criando = false) {
  const mudouMaterial = !criando && MATERIAL_CAMPANHA.some((k) => k in novos && !igual(dados[k], dadosAtuais[k]));
  const tocouRevisao = "material_revisado_por" in novos || "data_revisao_material" in novos;
  const revisaoCompleta = !vazio(dados.material_revisado_por) && !vazio(dados.data_revisao_material);
  const revisaoNova = !igual(dados.material_revisado_por, dadosAtuais.material_revisado_por) || !igual(dados.data_revisao_material, dadosAtuais.data_revisao_material);
  // reenviar os mesmos valores (o formulario manda tudo) nao reaprova material que mudou; sem mudanca, converte a revisao
  // antiga (so os dois campos) na aprovacao que o envio confere
  const aprovando = ctx.papel === "direcao" && tocouRevisao && revisaoCompleta && (revisaoNova || (!mudouMaterial && !dadosAtuais.aprovacao_material));
  if (aprovando) {
    dados.aprovacao_material = { por: null, nome: String(ctx.nome ?? dados.material_revisado_por ?? "Direção").slice(0, 200), em: new Date().toISOString(), via: "formulario" };
    return;
  }
  // a direcao apagou a revisao pelo formulario: a aprovacao cai junto
  if (ctx.papel === "direcao" && tocouRevisao && !revisaoCompleta) delete dados.aprovacao_material;
  if (mudouMaterial) for (const k of CAMPOS_APROVACAO) delete dados[k];
}

/** Campos que o estado exige para este registro (aplicando o "quando" de cada exigencia). */
export function exigenciasDe(tipo: TipoRegistro, estado: string, r: Obj): string[] {
  const lista: Exigencia[] = tipo.exige_por_estado?.[estado] ?? [];
  const reg = { ...r, dados: (r.dados as Obj) ?? {} } as unknown as Registro;
  return lista.flatMap((x) => (typeof x === "string" ? [x] : !x.quando || passaFiltros(reg, [x.quando]) ? [x.campo] : []));
}
