// CLIENTES DO BACKUP DO ZOHO -> cadastro do VEOS (sem rede: so transforma). Usado por scripts/importar-clientes-zoho.mjs.
// O backup (CSV exportado do Zoho Books e do CRM) fica FORA do repositorio: tem dado pessoal. Aqui so a regra.
import { UFS, cnpjValido, cpfValido, normalizarCliente } from "../../apps/web/js/domain/clientes.js";

const limpo = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const digitos = (v) => String(v ?? "").replace(/\D/g, "");
export const chaveNome = (s) => limpo(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** CSV com virgula, aspas e quebra de linha dentro do campo (formato do export do Zoho). Devolve objetos pelo cabecalho. */
export function lerCsv(texto) {
  const linhas = [];
  let campo = "", linha = [], aspas = false;
  const t = String(texto ?? "").replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c !== '"') campo += c;
      else if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false;
    } else if (c === '"') aspas = true;
    else if (c === ",") { linha.push(campo); campo = ""; }
    else if (c === "\n") { linha.push(campo.replace(/\r$/, "")); linhas.push(linha); linha = []; campo = ""; }
    else campo += c;
  }
  if (campo || linha.length) { linha.push(campo.replace(/\r$/, "")); linhas.push(linha); }
  const [cab = [], ...corpo] = linhas;
  return corpo.filter((l) => l.some((v) => v !== "")).map((l) => Object.fromEntries(cab.map((k, i) => [k, l[i] ?? ""])));
}

const ESTADOS = { acre: "AC", alagoas: "AL", amapa: "AP", amazonas: "AM", bahia: "BA", ceara: "CE", "distrito federal": "DF", "espirito santo": "ES", goias: "GO", maranhao: "MA", "mato grosso": "MT", "mato grosso do sul": "MS", "minas gerais": "MG", para: "PA", paraiba: "PB", parana: "PR", pernambuco: "PE", piaui: "PI", "rio de janeiro": "RJ", "rio grande do norte": "RN", "rio grande do sul": "RS", rondonia: "RO", roraima: "RR", "santa catarina": "SC", "santa catatina": "SC", "sao paulo": "SP", sergipe: "SE", tocantins: "TO" };
/** "Santa Catarina", "SANTA CATARINA " ou "sc" -> "SC"; o que nao reconhece vira null. */
export function ufDoEstado(v) {
  const k = chaveNome(v);
  return UFS.includes(k.toUpperCase()) ? k.toUpperCase() : ESTADOS[k] ?? null;
}

const MIUDAS = new Set(["de", "da", "do", "das", "dos", "e"]);
/** Cidade escrita em maiusculas ou com o erro de digitacao conhecido volta ao nome certo. */
export function cidadeLimpa(v) {
  const s = limpo(v);
  if (!s) return null;
  if (["balneario camboriu", "balenario camboriu"].includes(chaveNome(s))) return "Balneário Camboriú";
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().split(" ").map((p, i) => (i && MIUDAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(" ");
}

/** Telefone com DDD (10 ou 11 digitos, sem o 55) ou null quando o numero esta incompleto ou grudado em outro. */
export function telefoneBR(v) {
  let d = digitos(v);
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  return Number(d.slice(0, 2)) >= 11 && d[1] !== "0" ? d : null;
}

const EMPRESA = /\b(ltda|eireli|s\/?a|epp|spe|cnpj|igreja|condom[ií]nio|residencial|empreendimentos?|investimentos?|incorporadora|construtora|holding|com[ée]rcio|ind[úu]stria|im[óo]veis|turismo|hotel|cl[íi]nica|medical|marmoraria|engenharia|arquitetura|architecture|studio|est[úu]dio|participa[çc][õo]es|administra[çc][ãa]o|persianas|infra|invest|palace)\b/i;
const EXEMPLO = /\bteste\b|test\b|\btemporário\b|campanha: manus|@exemplo\.|@example\./i;

/** Cadastro que nunca foi cliente (teste, provisorio, e-mail de exemplo). Devolve o motivo ou null. */
export function motivoParaPular(c) {
  const t = [c["Contact Name"], c.Notes, c.EmailID].join(" ");
  return EXEMPLO.test(t) ? "cadastro de teste ou exemplo no Zoho" : null;
}

function documentoDasNotas(...textos) {
  for (const m of textos.join(" ").matchAll(/\d[\d.\-/]{9,17}\d/g)) {
    const d = digitos(m[0]);
    if ((d.length === 11 && cpfValido(d)) || (d.length === 14 && cnpjValido(d))) return d;
  }
  return null;
}

const emailsDe = (c, pessoas, contatosCrm) => [...new Set([c.EmailID, ...pessoas.map((p) => p.EmailID), ...contatosCrm.map((k) => k["E-mail"])].map((e) => limpo(e).toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e)))];
const DA_VOICE = /@voiceambientesinteligentes\.|^voiceambientesinteligentes@/;
const CONTA_DA_CASA = /^voice[.\w-]*@gmail\.com$/;
/** Nome que termina no numero do apartamento ("Edificio Tal 702"): e a unidade de alguem, nao uma empresa. */
const UNIDADE = /\s\d{3,5}$/;

/**
 * Um cliente do Zoho Books + o que o CRM do Zoho sabia dele.
 *   contato  linha de Contatos.csv · pessoas  linhas de Pessoas_de_contato.csv do mesmo cliente
 *   conta    linha de Accounts_001.csv com o mesmo nome · contatosCrm  linhas de Contacts_001.csv dessa conta
 *   orcamentos  orcamentos dele no Zoho (mais novo primeiro) · obras  nomes das obras/negocios dele
 *   empresas  regex opcional com nomes de empresa que a regra geral nao reconhece (fica fora do repositorio)
 *   daCasa   e-mails que aparecem em mais de um cliente: sao da VOICE ou do dono, nunca do cliente
 * Devolve { dados (prontos para cliente_salvar), inativo, faltando: [...], erros: [...] }. Nada e inventado:
 * o que o Zoho nao tinha volta em `faltando`; numero incompleto vai para a observacao.
 */
export function clienteDoBackupZoho({ contato: c, pessoas = [], conta = null, contatosCrm = [], repetidos = [], orcamentos = [], obras = [], daCasa = new Set(), empresas = null }) {
  const original = limpo(c["Contact Name"]);
  const nome = original.replace(/^[?.\s]+|(?<=\S)\s*[?]+$|\s+[.]+$|(?<=[A-Za-zÀ-ú]{4})\.$/g, "").trim() || original;
  const empresa = limpo(c["Company Name"]);
  const obs = [`Importado do Zoho em 25/12/2026 (${limpo(c["Customer Number"])}, cadastrado lá em ${limpo(c["Created Time"]).slice(0, 10).split("-").reverse().join("/")}).`];

  const doc = documentoDasNotas(c.Notes, conta?.["Descrição"] ?? "");
  const ehEmpresa = doc ? doc.length === 14 : !UNIDADE.test(nome) && (EMPRESA.test(`${nome} ${empresa}`) || Boolean(empresas?.test(nome)));

  const numeros = [c.MobilePhone, c.Phone, c["Billing Phone"], c["Shipping Phone"], ...pessoas.flatMap((p) => [p.MobilePhone, p.Phone]), conta?.Telefone, ...contatosCrm.flatMap((k) => [k.Celular, k.Telefone, k["Telefone Residencial"]]), ...orcamentos.flatMap((o) => [...(o.pessoas ?? []).flatMap((p) => [p.mobile, p.phone]), o.cobranca?.phone])].map(limpo).filter((v) => digitos(v).length > 2);
  const bons = [...new Set(numeros.map(telefoneBR).filter(Boolean))];
  const ruins = [...new Set(numeros.filter((n) => !telefoneBR(n)))];
  if (bons.length > 1) obs.push(`Outros telefones: ${bons.slice(1, 4).join(", ")}.`);
  if (ruins.length && !bons.length) obs.push(`Telefone incompleto no Zoho: ${ruins.slice(0, 2).join(", ")}.`);

  const todos = emailsDe(c, pessoas, contatosCrm).filter((e) => !DA_VOICE.test(e) && !daCasa.has(e));
  const emails = todos.filter((e) => !CONTA_DA_CASA.test(e)), contas = todos.filter((e) => CONTA_DA_CASA.test(e));
  if (contas.length) obs.push(`Conta da casa (Alexa/Google, criada pela VOICE): ${contas.join(", ")}.`);
  if (emails.length > 1) obs.push(`Outros e-mails: ${emails.slice(1, 3).join(", ")}.`);

  const k = contatosCrm[0] ?? {};
  const enderecos = [
    [c["Shipping Address"], c["Shipping Code"], c["Shipping City"], c["Shipping State"]], [c["Billing Address"], c["Billing Code"], c["Billing City"], c["Billing State"]],
    [conta?.["Rua de entrega"], conta?.["CEP de Entrega"], conta?.["Cidade de Entrega"], conta?.["Estado de Entrega"]], [conta?.["Rua de cobrança"], conta?.["CEP de cobrança"], conta?.["Cidade de cobrança"], conta?.["Estado de cobrança"]],
    [k["Rua de Correspondência"], k["CEP de Correspondência"], k["Cidade de Correspondência"], k["Estado de Correspondência"]],
    ...orcamentos.flatMap((o) => [o.entrega, o.cobranca]).filter(Boolean).map((e) => [e.address, e.zip, e.city, e.state]),
  ].map((e) => e.map(limpo));
  const end = enderecos.find(([rua]) => rua) ?? enderecos.find(([, , cidade]) => cidade) ?? ["", "", "", ""];
  const endereco = [end[0], end[1] && !digitos(end[0]).includes(digitos(end[1])) ? `CEP ${end[1]}` : ""].filter(Boolean).join(", ");

  const pessoa = limpo(`${c["First Name"]} ${c["Last Name"]}`).replace(/\s*[?.]+$/, "").replace(/^[?.\s]+/, "");
  const contatoNome = pessoa.length > 1 && chaveNome(pessoa) !== chaveNome(nome) ? pessoa : null;
  if (empresa && chaveNome(empresa) !== chaveNome(original)) obs.push(`Empresa: ${empresa}.`);
  if (obras.length) obs.push(`Obra(s) no Zoho: ${obras.slice(0, 6).join("; ")}.`);
  const nota = limpo(c.Notes);
  if (nota && !/^(cpf|cnpj)\b/i.test(nota)) obs.push(nota);
  if (/^(cpf|cnpj)\b/i.test(nota) && !doc) obs.push(`No Zoho: ${nota} (número não confere).`);
  if (nome !== original) obs.push("Sobrenome não estava no Zoho.");
  if (repetidos.length) obs.push(`Mesmo nome em outro cadastro do Zoho (${repetidos.join(", ")}): conferir se é a mesma pessoa.`);

  const { dados, erros } = normalizarCliente({
    tipo: ehEmpresa ? "pj" : "pf", nome, documento: doc, contato_nome: contatoNome, telefone: bons[0], email: emails[0],
    cidade: cidadeLimpa(end[2]), uf: ufDoEstado(end[3]), endereco_obra: endereco, origem: "cliente_antigo_reativacao",
    observacao: obs.join(" "), aceita_contato: !contatosCrm.some((x) => String(x["Opção de Sair do E-mail"]).toLowerCase() === "true"),
  });
  const faltando = [["telefone", dados.telefone], ["e-mail", dados.email], ["endereço", dados.endereco_obra], ["cidade", dados.cidade], ["CPF/CNPJ", dados.documento]].filter(([, v]) => !v).map(([n]) => n);
  return { dados: { ...dados, zoho_contact_id: limpo(c["Contact ID"]) }, inativo: c.Status === "Inactive", faltando, erros: erros.filter((e) => !/pelo menos um contato/.test(e)) };
}

/** Junta as tabelas do backup e devolve { clientes, pulados }. */
export function montarImportacao({ contatos, pessoas = [], contas = [], contatosCrm = [], orcamentos = [], negocios = [], empresas = null }) {
  const contaPor = new Map(contas.map((a) => [chaveNome(a["Conta Nome"]), a]));
  const nomes = new Map();
  for (const c of contatos) { const n = chaveNome(c["Contact Name"]); nomes.set(n, [...(nomes.get(n) ?? []), c]); }
  const deQuem = new Map();
  for (const c of contatos) for (const e of emailsDe(c, pessoas.filter((p) => p["Customer ID"] === c["Contact ID"]), [])) deQuem.set(e, (deQuem.get(e) ?? 0) + 1);
  const daCasa = new Set([...deQuem].filter(([, n]) => n > 1).map(([e]) => e));
  const clientes = [], pulados = [];
  for (const c of contatos) {
    const motivo = motivoParaPular(c);
    if (motivo) { pulados.push({ nome: limpo(c["Contact Name"]), motivo }); continue; }
    const iguais = nomes.get(chaveNome(c["Contact Name"])).filter((x) => x !== c);
    // nome repetido no Zoho: a conta do CRM nao diz de qual dos dois ela e, entao so o proprio cadastro do Books vale
    const conta = iguais.length ? null : contaPor.get(chaveNome(c["Contact Name"])) ?? null;
    const dele = orcamentos.filter((o) => o.cliente_id === c["Contact ID"]);
    const obras = [...new Set([...dele.map((o) => limpo(o.obra)), ...(conta ? negocios.filter((n) => n["Conta Nome.id"] === conta["ID do registro"]).map((n) => limpo(n["Negócio Nome"])) : [])].filter((n) => n && chaveNome(n) !== chaveNome(c["Contact Name"])))];
    clientes.push(clienteDoBackupZoho({
      contato: c, pessoas: pessoas.filter((p) => p["Customer ID"] === c["Contact ID"]), conta,
      contatosCrm: conta ? contatosCrm.filter((k) => k["Conta Nome.id"] && k["Conta Nome.id"] === conta["ID do registro"]) : [],
      repetidos: iguais.map((x) => limpo(x["Customer Number"])), orcamentos: dele, obras, daCasa, empresas,
    }));
  }
  return { clientes, pulados };
}
