// Setor Financeiro (CFO) na funcao "api": projetos, fases, recebimentos, compromissos
// e cenario de compra proposta. Cada gravacao devolve a reavaliacao do caixa (vigia).
// Acesso: papeis direcao e financas. Usuario real ve e cria projetos de PRODUCAO; o robo de teste continua so no ambiente TESTE (decisao de 21/12/2026: a empresa comeca zerada e preenche pelo uso).
//   POST /projetos/:id/recebimentos   recusa quando a soma (sem estornados) passaria do valor do contrato
//   POST /projetos/:id/estorno        {recebimento_id, motivo}   o original fica (imutavel) e sai das somas
//   POST /projetos/:id/status         {status: ativo|concluido (encerrado)|cancelado, motivo}   encerrado nao recebe lancamento
import { avaliarCaixaProjeto } from "../_shared/regras/caixa.ts";
import { brl, centavos, centavosOuNulo, RegraError } from "../_shared/regras/dinheiro.ts";
import { HttpError, lerCorpo, type Membro, servico } from "../_shared/banco.ts";
import { ehTeste } from "../_shared/teste.ts";

const PAPEIS = ["direcao", "financas"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const COD_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;

const SELECAO =
  "id,codigo,nome,cliente,valor_contrato::text,status,criado_em," +
  "fases(id,codigo,nome,custos::text,encargos::text)," +
  "recebimentos(id,data,valor::text,fase_id,descricao,criado_em,estorno:recebimentos_estornos(motivo,criado_em))," +
  "compromissos(id,descricao,contraparte,valor::text,pago::text,vencimento,criado_em)";

type Obj = Record<string, unknown>;

function texto(v: unknown, ctx: string, max: number, obrigatorio = true): string | null {
  if (v === null || v === undefined || v === "") {
    if (obrigatorio) throw new RegraError(`${ctx}: obrigatorio`);
    return null;
  }
  if (typeof v !== "string" || [...v].length > max) throw new RegraError(`${ctx}: texto de ate ${max} caracteres`);
  return v.trim();
}

function data(v: unknown, ctx: string, obrigatorio = true): string | null {
  if (v === null || v === undefined || v === "") {
    if (obrigatorio) throw new RegraError(`${ctx}: obrigatoria (AAAA-MM-DD)`);
    return null;
  }
  if (typeof v !== "string" || !dataReal(v)) throw new RegraError(`${ctx}: data inválida (AAAA-MM-DD)`);
  return v;
}

/** Data AAAA-MM-DD que existe no calendario (30/02 e mes 13 nao passam). */
export function dataReal(v: string) {
  if (!DATA_RE.test(v)) return false;
  const t = Date.parse(`${v}T12:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v;
}

/** Recebimento estornado sai das somas (o registro original continua, imutavel). */
const estornado = (r: Obj) => Boolean(Array.isArray(r.estorno) ? r.estorno.length : r.estorno);

/** Erros do banco em linguagem simples (duplicidade e data impossivel). */
function traduzir(e: unknown): unknown {
  const msg = e instanceof Error ? e.message : "";
  if (/duplicate key|unique constraint|23505/i.test(msg)) return new HttpError(400, "já existe um registro igual (por exemplo, um projeto com este código)");
  if (/date\/time field value out of range|invalid input syntax for type date|22008/i.test(msg)) return new HttpError(400, "data inválida");
  return e;
}

/** Converte o registro do banco na entrada das regras de caixa. */
export function paraRegras(p: Obj, compra?: Obj) {
  const fases = (p.fases as Obj[]) ?? [];
  const codigoDaFase = Object.fromEntries(fases.map((f) => [f.id, f.codigo]));
  return {
    codigo: p.codigo,
    valor_contrato: p.valor_contrato ?? null,
    fases: fases.map((f) => ({ id: f.codigo, nome: f.nome, custos: f.custos, encargos: f.encargos })),
    recebimentos: ((p.recebimentos as Obj[]) ?? []).filter((r) => !estornado(r)).map((r) => ({ valor: r.valor, fase: r.fase_id ? codigoDaFase[r.fase_id as string] : null })),
    compromissos: ((p.compromissos as Obj[]) ?? []).map((c) => ({ valor: c.valor })),
    ...(compra ? { compra_proposta: compra } : {}),
  };
}

async function carregar(id: string, amb: string) {
  if (!UUID_RE.test(id)) throw new HttpError(404, "projeto inexistente");
  const rows = await servico(`/rest/v1/projetos?id=eq.${id}&ambiente=eq.${amb}&select=${SELECAO}`);
  if (!rows?.length) throw new HttpError(404, "projeto inexistente");
  return rows[0] as Obj;
}

async function registrar(eu: Membro, req: Request, tipo: string, projetoId: string | null, dados: Obj) {
  const ambiente = ehTeste(eu) ? "TESTE" : "PRODUCAO";
  const chave = req.headers.get("Idempotency-Key") ?? "";
  if (!CHAVE_RE.test(chave)) throw new HttpError(400, "Idempotency-Key obrigatorio (16-64 caracteres)");
  return await servico("/rest/v1/rpc/registrar_financeiro", {
    method: "POST",
    body: JSON.stringify({ p: { chave: `${eu.user_id}:${chave}`, usuario_id: eu.user_id, tipo, projeto_id: projetoId, dados, ambiente } }),
  });
}

export async function rotearFinanceiro(req: Request, partes: string[], eu: Membro) {
  try {
    return await rotear(req, partes, eu);
  } catch (e) {
    throw traduzir(e);
  }
}

const SITUACOES: Record<string, string> = { ativo: "ativo", reabrir: "ativo", concluido: "concluido", encerrado: "concluido", cancelado: "cancelado" };

async function rotear(req: Request, partes: string[], eu: Membro) {
  if (!PAPEIS.includes(eu.papel)) throw new HttpError(403, "acesso restrito a Direção e Finanças");
  const [, id, sub] = partes;
  const amb = ehTeste(eu) ? "TESTE" : "PRODUCAO";

  // GET /projetos -> lista com avaliacao de caixa
  if (req.method === "GET" && !id) {
    const rows: Obj[] = await servico(`/rest/v1/projetos?ambiente=eq.${amb}&select=${SELECAO}&order=criado_em.desc&limit=50`);
    return {
      projetos: rows.map((p) => {
        const a = avaliarCaixaProjeto(paraRegras(p));
        return { id: p.id, codigo: p.codigo, nome: p.nome, cliente: p.cliente, status: p.status, situacao: a.situacao, resumo: a.resumo, avisos: a.avisos.length };
      }),
    };
  }
  // POST /projetos -> novo projeto (real para quem usa de verdade; TESTE para o robô)
  if (req.method === "POST" && !id) {
    const b = (await lerCorpo(req)) as Obj;
    let codigo = texto(b.codigo, "codigo", 64, amb === "TESTE")!;
    if (amb === "TESTE") {
      if (!COD_RE.test(codigo) || !codigo.includes("TESTE")) throw new RegraError("codigo: use letras/números e inclua 'TESTE' (ex.: PRJ-TESTE-001)");
    } else {
      // projeto real: o código é opcional e o VEOS numera (PRJ-001, PRJ-002...)
      if (!codigo) { const n = (await servico(`/rest/v1/projetos?ambiente=eq.PRODUCAO&select=id&limit=2000`)).length + 1; codigo = `PRJ-${String(n).padStart(3, "0")}`; }
      if (!COD_RE.test(codigo)) throw new RegraError("codigo: use letras, números, ponto, hífen ou sublinhado");
    }
    const vc = centavosOuNulo(b.valor_contrato === "" ? null : b.valor_contrato, "valor_contrato");
    if (vc !== null && vc <= 0n) throw new RegraError("valor_contrato: deve ser maior que zero (ou vazio se ainda não definido)");
    const reg = await registrar(eu, req, "projeto", null, {
      codigo, nome: texto(b.nome, "nome", 160), cliente: texto(b.cliente, "cliente", 160, false), valor_contrato: b.valor_contrato || null,
    });
    const p = await carregar(reg.id, amb);
    return { ...reg, projeto: p, avaliacao: avaliarCaixaProjeto(paraRegras(p)) };
  }

  const p = await carregar(id, amb);
  // GET /projetos/:id -> detalhe + avaliacao
  if (req.method === "GET" && !sub) return { projeto: p, avaliacao: avaliarCaixaProjeto(paraRegras(p)) };

  if (req.method === "POST" && sub === "compra-proposta") {
    // cenario: nada e gravado nem aprovado
    const b = (await lerCorpo(req)) as Obj;
    centavos(b.valor, "valor", true);
    const compra = { valor: b.valor, fase: b.fase || null, descricao: texto(b.descricao, "descricao", 200, false) ?? "compra proposta" };
    return { projeto: { id: p.id, codigo: p.codigo, nome: p.nome }, avaliacao: avaliarCaixaProjeto(paraRegras(p, compra)) };
  }

  let tipo: string, dados: Obj;
  const b = (await lerCorpo(req)) as Obj;
  if (req.method === "POST" && sub === "fases") {
    const codigo = texto(b.codigo, "codigo", 64)!;
    if (!COD_RE.test(codigo)) throw new RegraError("codigo da fase: letras, números, '.', '_' ou '-'");
    centavos(b.custos, "custos");
    centavos(b.encargos, "encargos");
    tipo = "fase";
    dados = { codigo, nome: texto(b.nome, "nome", 120), custos: b.custos, encargos: b.encargos };
  } else if (req.method === "POST" && sub === "recebimentos") {
    const novo = centavos(b.valor, "valor", true);
    // teto: a soma dos recebimentos (sem os estornados) nao passa do valor do contrato
    if (p.valor_contrato !== null && p.valor_contrato !== undefined) {
      const contrato = centavos(String(p.valor_contrato), "valor_contrato");
      const ja = ((p.recebimentos as Obj[]) ?? []).filter((r) => !estornado(r)).reduce((s, r) => s + centavos(String(r.valor), "recebimento"), 0n);
      if (ja + novo > contrato) throw new HttpError(400, `Recebimento recusado: com ele, o projeto somaria ${brl(ja + novo)} recebidos, acima do contrato de ${brl(contrato)}. Confira o valor ou ajuste o contrato.`);
    }
    tipo = "recebimento";
    dados = { valor: b.valor, data: data(b.data, "data"), fase_codigo: texto(b.fase_codigo, "fase_codigo", 64, false), descricao: texto(b.descricao, "descricao", 200, false) };
  } else if (req.method === "POST" && sub === "compromissos") {
    const valor = centavos(b.valor, "valor", true);
    const pago = b.pago === undefined || b.pago === null || b.pago === "" ? 0n : centavos(b.pago, "pago");
    if (pago > valor) throw new RegraError("pago: não pode passar do valor do compromisso");
    tipo = "compromisso";
    dados = { descricao: texto(b.descricao, "descricao", 200), contraparte: texto(b.contraparte, "contraparte", 160, false), valor: b.valor, pago: b.pago || "0", vencimento: data(b.vencimento, "vencimento", false) };
  } else if (req.method === "POST" && sub === "estorno") {
    // estorno de recebimento lancado errado: o original fica (imutavel) e sai das somas
    const rid = String(b.recebimento_id ?? "");
    const rec = ((p.recebimentos as Obj[]) ?? []).find((r) => r.id === rid);
    if (!UUID_RE.test(rid) || !rec) throw new HttpError(404, "recebimento inexistente neste projeto");
    if (estornado(rec)) throw new HttpError(400, "este recebimento já foi estornado");
    const motivo = texto(b.motivo, "motivo", 500);
    if (!motivo || motivo.length < 3) throw new RegraError("motivo: explique o estorno (mínimo 3 letras)");
    tipo = "estorno";
    dados = { recebimento_id: rid, motivo, valor: rec.valor, data: rec.data };
  } else if (req.method === "POST" && sub === "status") {
    // encerrar (concluido), cancelar ou reabrir (ativo) o projeto, sempre com motivo
    const para = SITUACOES[String(b.status ?? "")];
    if (!para) throw new RegraError("status: use ativo, concluido (encerrado) ou cancelado");
    const motivo = texto(b.motivo, "motivo", 500);
    if (!motivo || motivo.length < 3) throw new RegraError("motivo: explique a mudança de situação (mínimo 3 letras)");
    if (p.status === para) return { id: p.id, repetido: true, projeto: p, avaliacao: avaliarCaixaProjeto(paraRegras(p)) };
    tipo = "status";
    dados = { status: para, de: p.status, motivo };
  } else {
    throw new HttpError(404, "rota inexistente");
  }
  const reg = await registrar(eu, req, tipo, p.id as string, dados);
  const atualizado = await carregar(p.id as string, amb);
  return { ...reg, projeto: atualizado, avaliacao: avaliarCaixaProjeto(paraRegras(atualizado)) };
}
