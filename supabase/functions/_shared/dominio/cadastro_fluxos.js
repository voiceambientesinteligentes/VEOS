// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/cadastro_fluxos.js - nao editar a mao.
// CADASTRO DO CLIENTE pela conversa (IA do VEOS, Muse, Claude): le o checklist, faz as proximas perguntas e guarda o que a pessoa
// disser no lugar certo (dado do cliente, dado da obra, pessoa, orcamento de terceiros ou link de arquivo). Nunca inventa.
import { FASES_OBRA, ORIGENS, TIPOS_IMOVEL } from "./clientes.js";
import { campoDoCadastro, CAMPOS_CADASTRO, itemDoCadastro, juntarPessoas, TERCEIROS } from "./cadastro_cliente.js";
import { noMeio } from "./texto.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const sem = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const t = (v) => String(v ?? "").trim();
export const COLUNAS_CLIENTE = ["nome", "tipo", "documento", "contato_nome", "telefone", "email", "cidade", "uf", "endereco_obra", "tipo_imovel", "fase_obra", "origem", "parceiro", "aceita_contato", "observacao"];
export const OPCOES_CLIENTE = { origem: ORIGENS, tipo_imovel: TIPOS_IMOVEL, fase_obra: FASES_OBRA };
const nomeDoCampo = (k) => noMeio(campoDoCadastro(k)?.[1] ?? itemDoCadastro(k)?.nome ?? k);
export const EXTRAS_CLIENTE = CAMPOS_CADASTRO.map(([k]) => k);

/** Um cliente pelo id, codigo ou nome. Mais de um = devolve as opcoes (nunca chuta). */
export async function acharCliente(termo, chamar) {
  const v = t(termo);
  if (UUID_RE.test(v)) return { id: v };
  if (v.length < 2) throw new Error("diga o cliente (nome ou código CLI-)");
  const { clientes } = await chamar("GET", `comercial/clientes?busca=${encodeURIComponent(v)}`), exatos = clientes.filter((c) => sem(c.nome) === sem(v) || sem(c.codigo) === sem(v)), certo = exatos.length === 1 ? exatos[0] : clientes.length === 1 ? clientes[0] : null;
  if (certo) return { id: certo.id };
  return { escolher: clientes.length ? { precisa_escolher: true, pergunta: "Qual destes clientes?", opcoes: clientes.slice(0, 10).map((c) => ({ id: c.id, codigo: c.codigo, nome: c.nome, cidade: c.cidade })) } : { nao_encontrado: true, dica: "cliente não cadastrado: use veos_onboarding_cliente ou veos_criar_cliente" } };
}

/** Resumo curto do checklist, com as proximas perguntas prontas. */
export const resumirChecklist = (c, quantas = 3) => ({ etapa: c.etapa_atual, preenchido: `${c.feitos} de ${c.total}`, falta_agora: c.falta_agora.map((i) => i.nome), perguntar_agora: c.falta_agora.slice(0, quantas).map((i) => i.pergunta), mais_adiante: c.falta_depois.length ? c.falta_depois.map((i) => i.nome) : undefined });

export async function verChecklist({ cliente }, chamar) {
  const a = await acharCliente(cliente, chamar);
  if (a.escolher) return a.escolher;
  const d = await chamar("GET", `comercial/clientes/${a.id}/cadastro`), { dispensados, ...dados } = d.cadastro;
  const avisos = d.checklist.etapas.flatMap((e) => e.itens).filter((i) => i.aviso).map((i) => i.aviso);
  return { cliente_id: a.id, link: `#/clientes/${a.id}`, ...resumirChecklist(d.checklist), avisos: avisos.length ? avisos : undefined, dados, nao_se_aplica: Object.keys(dispensados ?? {}).map((i) => itemDoCadastro(i)?.nome ?? i),
    arquivos: d.arquivos?.filter((x) => !x.arquivado).map((x) => ({ tipo: x.tipo, nome: x.nome, link: x.link || undefined, detalhe: Object.keys(x.detalhe ?? {}).length ? x.detalhe : undefined })), comparacao: d.comparacao.length ? d.comparacao.map((x) => x.texto) : undefined,
    casas: d.instalacoes.map((k) => ({ codigo: k.codigo, imovel: k.imovel, etapa: k.etapa, conta_alexa: k.conta_alexa || undefined, backup: k.backup.estado, falta_no_backup: k.backup.faltas.length ? k.backup.faltas : undefined })) };
}

export async function guardarCadastro(a, chamar) {
  const c = await acharCliente(a.cliente, chamar);
  if (c.escolher) return c.escolher;
  const feito = [], problemas = [], rota = `comercial/clientes/${c.id}`;
  const passo = async (nome, fn) => { try { await fn(); feito.push(nome); } catch (e) { problemas.push(`${nome}: ${String(e?.message ?? e).slice(0, 200)}`); } };
  const so = (l) => Object.fromEntries(l.filter((k) => a.dados?.[k] !== undefined).map((k) => [k, a.dados[k]]));
  const colunas = so(COLUNAS_CLIENTE), extras = so(EXTRAS_CLIENTE), estranhos = Object.keys(a.dados ?? {}).filter((k) => !COLUNAS_CLIENTE.includes(k) && !EXTRAS_CLIENTE.includes(k));
  if (estranhos.length) problemas.push(`campos que não existem: ${estranhos.join(", ")}`);
  if (a.pessoas?.length) extras.pessoas = juntarPessoas((await chamar("GET", `${rota}/cadastro`)).cadastro.pessoas, a.pessoas);
  const dispensar = Object.fromEntries([...(a.nao_se_aplica ?? []).map((i) => [i, true]), ...(a.voltar_a_pedir ?? []).map((i) => [i, false])].filter(([i]) => itemDoCadastro(i) || (problemas.push(`item desconhecido: ${i}`), false)));
  // um campo invalido nao derruba os outros: se o conjunto for recusado, tenta um por um
  const juntos = async (nome, campos, gravar) => {
    const l = Object.entries(campos);
    if (!l.length) return;
    try { await gravar(campos); feito.push(`${nome} (${l.length})`); }
    catch (e) { if (l.length === 1) problemas.push(String(e?.message ?? e).slice(0, 300)); else for (const [k, v] of l) await gravar({ [k]: v }).then(() => feito.push(nomeDoCampo(k)), (y) => problemas.push(String(y?.message ?? y).slice(0, 300))); }
  };
  await juntos("dados do cliente", colunas, (d) => chamar("POST", rota, d));
  await juntos("dados da obra e do projeto", extras, (cadastro) => chamar("POST", `${rota}/cadastro`, { cadastro }));
  if (Object.keys(dispensar).length) await passo("o que não se aplica", () => chamar("POST", `${rota}/cadastro`, { dispensar }));
  for (const x of a.orcamentos_de_terceiros ?? []) await passo(`orçamento de ${t(x.empresa) || "outra empresa"}`, () => chamar("POST", `${rota}/arquivos`, { tipo: TERCEIROS, link: t(x.link) || undefined, detalhe: { empresa: x.empresa, valor: x.valor, data: x.data, escopo: x.escopo } }));
  for (const x of a.links ?? []) await passo(`${t(x.tipo) || "arquivo"} (link)`, () => chamar("POST", `${rota}/arquivos`, { tipo: x.tipo, link: x.link, nome: x.nome }));
  if (!feito.length && !problemas.length) return { nada_mudou: true };
  const d = await chamar("GET", `${rota}/cadastro`);
  return { ok: !problemas.length, cliente_id: c.id, link: `#/clientes/${c.id}`, feito, problemas: problemas.length ? problemas : undefined, ...resumirChecklist(d.checklist), comparacao: d.comparacao.length ? d.comparacao.map((x) => x.texto) : undefined };
}
