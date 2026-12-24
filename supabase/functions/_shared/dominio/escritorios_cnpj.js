// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/escritorios_cnpj.js - nao editar a mao.
// ESCRITORIOS PELO CNPJ (CSO-17), sem DOM: regras puras usadas pelo job mensal (scripts/cnpj-escritorios.mjs),
// pela API (GET /prospeccao/escritorios, "virar parceiro" e "adicionar a campanha" em lote) e pela tela de Prospeccao.
// Fonte: dados abertos do CNPJ da Receita Federal (so dados publicos de empresa). Nada de Instagram nem sites.
// Layout dos arquivos (CSV com ";", campos entre aspas, ISO-8859-1, sem cabecalho):
//   Estabelecimentos: 0 cnpj_basico, 1 ordem, 2 dv, 3 matriz(1)/filial(2), 4 nome_fantasia, 5 situacao (02 = ativa),
//     6 data_situacao, 7 motivo, 8 cidade_exterior, 9 pais, 10 inicio (AAAAMMDD), 11 cnae_principal, 12 cnaes_secundarios (",")
//     13 tipo_logradouro, 14 logradouro, 15 numero, 16 complemento, 17 bairro, 18 cep, 19 uf, 20 municipio (codigo da Receita),
//     21 ddd1, 22 telefone1, 23 ddd2, 24 telefone2, 25 ddd_fax, 26 fax, 27 email, 28 situacao_especial, 29 data_situacao_especial
//   Empresas: 0 cnpj_basico, 1 razao_social, 2 natureza, 3 qualificacao, 4 capital, 5 porte, 6 ente
//   Municipios: 0 codigo, 1 nome

/** CNAEs procurados (principal OU secundario). */
export const CNAES_ALVO = { "7111100": "arquitetura", "7410202": "interiores" };
export const ROTULO_CNAE = { "7111100": "7111-1/00 Arquitetura", "7410202": "7410-2/02 Design de interiores" };
export const ROTULO_AREA = { arquitetura: "Arquitetura", interiores: "Design de interiores", ambos: "Arquitetura e interiores" };
export const SITUACOES = { "01": "nula", "02": "ativa", "03": "suspensa", "04": "inapta", "08": "baixada" };
export const PORTES = { "00": "nao_informado", "01": "micro", "03": "pequeno", "05": "demais" };
export const ROTULO_PORTE = { nao_informado: "Não informado", micro: "Microempresa", pequeno: "Pequeno porte", demais: "Demais" };
/** Regiao padrao: Santa Catarina inteira (configuravel no job: REGIAO_UF e REGIAO_MUNICIPIOS). */
export const REGIAO_PADRAO = { ufs: ["SC"], municipios: [] };
export const POR_PAGINA = 30;

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const MINUSCULAS = new Set(["de", "da", "do", "das", "dos", "e", "em", "a", "o"]);
const SIGLAS = new Set(["ME", "EPP", "EIRELI", "LTDA.", "S/A", "SA", "S.A.", "SS", "S/S", "SPE", "II", "III", "IV"]);

export const semAcento = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "");
/** Texto de busca: sem acento, minusculo, espacos simples (para ilike no banco). */
export const textoBusca = (...partes) => semAcento(partes.filter(Boolean).join(" ")).toLowerCase().replace(/[^a-z0-9@. ]+/g, " ").replace(/\s+/g, " ").trim();
const limpo = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const digitos = (v) => String(v ?? "").replace(/\D/g, "");

/** Uma linha do CSV da Receita (";" e aspas, com "" como aspas escapadas). */
export function lerLinhaCsv(linha) {
  const campos = [];
  let i = 0;
  const n = linha.length;
  while (i <= n) {
    if (linha[i] === '"') {
      let v = "";
      i++;
      while (i < n) {
        if (linha[i] === '"') {
          if (linha[i + 1] === '"') { v += '"'; i += 2; continue; }
          i++;
          break;
        }
        v += linha[i++];
      }
      campos.push(v);
      while (i < n && linha[i] !== ";") i++;
      i++;
    } else {
      const fim = linha.indexOf(";", i);
      if (fim === -1) { campos.push(linha.slice(i).replace(/\r$/, "")); break; }
      campos.push(linha.slice(i, fim));
      i = fim + 1;
      if (i === n) { campos.push(""); break; }
    }
  }
  return campos;
}

/** Le a regiao do job: "SC" ou "SC,PR" e municipios opcionais por nome ("Itajaí, Balneário Camboriú"). */
export function lerRegiao({ ufs = "", municipios = "" } = {}) {
  const u = String(ufs || "").split(/[,;\s]+/).map((x) => x.trim().toUpperCase()).filter((x) => /^[A-Z]{2}$/.test(x));
  const m = String(municipios || "").split(/[,;]+/).map((x) => textoBusca(x)).filter(Boolean);
  return { ufs: u.length ? [...new Set(u)] : [...REGIAO_PADRAO.ufs], municipios: [...new Set(m)] };
}

/**
 * Pre-filtro barato na linha crua (antes de separar os campos): precisa citar um CNAE alvo e uma UF da regiao.
 * Elimina quase tudo sem custo; o filtro de verdade e `filtrarEstabelecimento`.
 */
export function passaPreFiltro(linha, ufs = REGIAO_PADRAO.ufs) {
  if (!linha.includes("7111100") && !linha.includes("7410202")) return false;
  return ufs.some((uf) => linha.includes(`"${uf}"`) || linha.includes(`;${uf};`));
}

/** Area do escritorio pelos CNAEs (principal + secundarios); null se nenhum CNAE alvo. */
export function areaDe(principal, secundarios = []) {
  const todos = [principal, ...secundarios];
  const arq = todos.includes("7111100"), int = todos.includes("7410202");
  return arq && int ? "ambos" : arq ? "arquitetura" : int ? "interiores" : null;
}

/** "(47) 3333-4444" / "(47) 99999-4444" a partir de DDD e numero da Receita; null se nao parecer telefone. */
export function normalizarTelefone(ddd, numero) {
  let d = digitos(ddd), t = digitos(numero);
  if (!t) return null;
  if (!d && (t.length === 10 || t.length === 11)) { d = t.slice(0, 2); t = t.slice(2); }
  d = d.replace(/^0+/, "");
  if (d.length > 2) d = d.slice(-2);
  if (!/^[1-9][1-9]$/.test(d) || !/^\d{8,9}$/.test(t) || /^(\d)\1+$/.test(t)) return null;
  return `(${d}) ${t.slice(0, t.length - 4)}-${t.slice(-4)}`;
}

/** E-mail minusculo e valido, ou null. */
export function normalizarEmail(v) {
  const e = limpo(v).toLowerCase().replace(/\s/g, "");
  return e && EMAIL_RE.test(e) && e.length <= 254 ? e : null;
}

/** "20150312" -> "2015-03-12"; null se vazio/invalido. */
export function dataReceita(v) {
  const s = digitos(v);
  if (!/^\d{8}$/.test(s) || s === "00000000") return null;
  const iso = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  const t = Date.parse(`${iso}T00:00:00Z`);
  return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== iso ? null : iso;
}

export const formatarCnpj = (c) => { const d = digitos(c); return d.length === 14 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}` : String(c ?? ""); };
export const formatarCep = (c) => { const d = digitos(c); return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : null; };
export const formatarCnae = (c) => { const d = digitos(c); return d.length === 7 ? `${d.slice(0, 4)}-${d.slice(4, 5)}/${d.slice(5)}` : String(c ?? ""); };

/** "ARQUITETURA SILVA E SOUZA LTDA" -> "Arquitetura Silva e Souza Ltda" (siglas mantidas). */
export function capitalizar(nome) {
  return limpo(nome).split(" ").map((p, i) => {
    if (SIGLAS.has(p.toUpperCase())) return p.toUpperCase();
    const m = p.toLowerCase();
    if (i > 0 && MINUSCULAS.has(m)) return m;
    return m.replace(/(^|[-/(.])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  }).join(" ");
}

/**
 * Filtro de um estabelecimento (campos ja separados). Devolve o escritorio normalizado (sem razao social/municipio por nome,
 * que vem das tabelas Empresas e Municipios) ou null se nao for: CNAE alvo, situacao ATIVA, UF da regiao (e municipio, se dado).
 * `municipiosCodigos`: Set de codigos da Receita (vazio/null = todos da UF).
 */
export function filtrarEstabelecimento(c, { ufs = REGIAO_PADRAO.ufs, municipiosCodigos = null } = {}) {
  if (!Array.isArray(c) || c.length < 28) return null;
  if (c[5] !== "02") return null;
  const uf = limpo(c[19]).toUpperCase();
  if (!ufs.includes(uf)) return null;
  if (municipiosCodigos && municipiosCodigos.size && !municipiosCodigos.has(limpo(c[20]))) return null;
  const principal = digitos(c[11]);
  const secundarios = String(c[12] ?? "").split(",").map(digitos).filter((x) => x.length === 7);
  const area = areaDe(principal, secundarios);
  if (!area) return null;
  const cnpj = `${digitos(c[0]).padStart(8, "0")}${digitos(c[1]).padStart(4, "0")}${digitos(c[2]).padStart(2, "0")}`;
  if (!/^\d{14}$/.test(cnpj)) return null;
  const telefones = [...new Set([normalizarTelefone(c[21], c[22]), normalizarTelefone(c[23], c[24])].filter(Boolean))];
  const endereco = [limpo(`${limpo(c[13])} ${limpo(c[14])}`), limpo(c[15]) && limpo(c[15]) !== "S/N" ? limpo(c[15]) : limpo(c[15]) ? "s/n" : "", limpo(c[16])].filter(Boolean);
  return {
    cnpj,
    cnpj_basico: cnpj.slice(0, 8),
    matriz: c[3] === "1",
    nome_fantasia: limpo(c[4]) || null,
    situacao: "ativa",
    data_inicio: dataReceita(c[10]),
    cnae_principal: principal,
    cnaes_secundarios: secundarios,
    area,
    logradouro: endereco.length ? endereco.join(", ").slice(0, 300) : null,
    bairro: limpo(c[17]) || null,
    cep: formatarCep(c[18]),
    uf,
    municipio_codigo: limpo(c[20]) || null,
    telefones,
    email: normalizarEmail(c[27]),
  };
}

/** Linha da tabela public.escritorios_cnpj (upsert por cnpj). Nao inclui as colunas do "virar lead". */
export function linhaParaBanco(est, { razao_social = null, porte = null } = {}, municipio = null, competencia, agora = new Date().toISOString()) {
  return {
    ...est,
    razao_social: razao_social ? limpo(razao_social) : null,
    porte: PORTES[porte] ?? (porte ? "nao_informado" : null),
    municipio: municipio ? limpo(municipio) : null,
    busca: textoBusca(razao_social, est.nome_fantasia, est.bairro, municipio, est.cnpj),
    competencia,
    atualizado_em: agora,
  };
}

/** Maior competencia AAAA-MM numa lista de nomes de pasta. */
export function competenciaMaisRecente(nomes) {
  return [...nomes].map((n) => String(n).replace(/\/+$/, "").split("/").pop()).filter((n) => /^\d{4}-(0[1-9]|1[0-2])$/.test(n)).sort().pop() ?? null;
}

/** Nome para mostrar: fantasia (se houver) senao razao social, com maiusculas e minusculas. */
export const nomeExibicao = (e) => capitalizar(e?.nome_fantasia || e?.razao_social || formatarCnpj(e?.cnpj));

/** Filtros da consulta GET /prospeccao/escritorios (normalizados; o servidor usa o mesmo). */
export function filtrosConsulta(q = {}) {
  const pegar = (k) => (typeof q.get === "function" ? q.get(k) : q[k]) ?? "";
  const busca = textoBusca(pegar("busca")).slice(0, 60);
  const municipio = limpo(pegar("municipio")).slice(0, 80);
  const contato = ["email", "telefone", "algum"].includes(pegar("contato")) ? pegar("contato") : "";
  const area = ["arquitetura", "interiores"].includes(pegar("area")) ? pegar("area") : "";
  const lead = ["sem", "com"].includes(pegar("lead")) ? pegar("lead") : "";
  const pagina = Math.max(1, Math.min(1000, Math.trunc(Number(pegar("pagina"))) || 1));
  return { busca, municipio, contato, area, lead, pagina };
}

/** Escritorio de arquitetura e parceiro (especificador), nao cliente final: tipo de parceiro pela area do CNPJ. */
export const TIPO_PARCEIRO_DA_AREA = { arquitetura: "arquiteto", interiores: "designer_interiores", ambos: "arquiteto" };
/** Quantos escritorios por vez no "Adicionar a campanha" (= limite diario de e-mails de prospeccao). */
export const LIMITE_LOTE = 30;

/** E-mail da Receita que costuma ser da contabilidade (o e-mail frio da cadencia nao vai para o contador). */
export const EMAIL_CONTABIL_RE = /contab|contabil|fiscal|financeiro|escritorio\.?\s?contabil/i;
/** E-mail do proprio escritorio (normalizado), ou null quando falta ou parece ser da contabilidade. */
export function emailProprio(v) {
  const e = normalizarEmail(v);
  return e && !EMAIL_CONTABIL_RE.test(e) ? e : null;
}

/**
 * Monta o registro "parceiro" prospectado do Comercial (mesmo formato do POST /registros) a partir de um escritorio.
 * Cai na cadencia parceiro_prospeccao (cafe tecnico, caderno tecnico), nao na de lead de cliente final. O parceiro
 * nao exige telefone: basta telefone OU e-mail da Receita. `hoje` = AAAA-MM-DD (fuso de Sao Paulo, quem chama passa).
 */
export function montarParceiro(e, hoje) {
  const erros = [];
  if (!e?.cnpj) erros.push("Escritório não encontrado.");
  const telefone = (e?.telefones ?? [])[0] ?? null;
  const email = emailProprio(e?.email);
  if (e?.cnpj && !telefone && !email) {
    erros.push(normalizarEmail(e?.email)
      ? "O único contato na Receita é um e-mail de contabilidade (não é do escritório). Ache o contato no site ou no Instagram do escritório e cadastre pela Prospecção ativa."
      : "Este escritório não tem telefone nem e-mail na Receita. Ache o contato no site ou no Instagram do escritório e cadastre pela Prospecção ativa.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(hoje ?? ""))) erros.push("Data de hoje inválida.");
  if (erros.length) return { erros };
  const nome = nomeExibicao(e);
  const cidade = e.municipio ? capitalizar(e.municipio) : null;
  const dados = {
    tipo_parceiro: TIPO_PARCEIRO_DA_AREA[e.area] ?? "arquiteto",
    escritorio: nome.slice(0, 500),
    contato: "a descobrir",
    nivel: "C",
    ultimo_contato: hoje,
  };
  if (telefone) dados.telefone = telefone;
  if (email) dados.email = email;
  for (const [campo, v] of [["endereco", e.logradouro], ["bairro", e.bairro], ["cidade", cidade], ["uf", e.uf], ["cep", e.cep]]) if (String(v ?? "").trim()) dados[campo] = (["endereco", "bairro"].includes(campo) ? capitalizar(v) : String(v)).trim().slice(0, 300);
  return { erros: [], registro: { setor: "vendas", tipo: "parceiro", titulo: `${nome}${cidade ? ` · ${cidade}` : ""} (prospecção)`.slice(0, 200), estado: "prospectado", responsavel: "gestor_parceiros", dados } };
}

/**
 * "Adicionar a campanha" em lote: quais escritorios viram parceiro e quais ficam de fora (e por que), sem duplicar.
 *   escritorios: linhas de escritorios_cnpj; bloqueados: Set de e-mails/telefones (so digitos) da lista de bloqueio;
 *   restante: quantos ainda cabem hoje (limite diario); jaConvertidos: ignora lead_registro_id (robo de teste);
 *   exigirPrincipal (padrao, lote): so entra quem tem arquitetura/interiores como atividade PRINCIPAL; com o CNAE alvo
 *   so como secundario (loja, atacado, construtora) fica de fora para conferir (o "Virar parceiro" de um so passa false).
 * -> { criar: [{ cnpj, registro }], pulados: [{ cnpj, nome, motivo }] }
 */
export function planejarLote(escritorios, { hoje, bloqueados = new Set(), restante = LIMITE_LOTE, ignorarConvertidos = false, exigirPrincipal = true } = {}) {
  const criar = [], pulados = [];
  const vistos = new Set(), emails = new Set();
  let cabe = Math.max(0, Math.min(LIMITE_LOTE, Math.trunc(Number(restante)) || 0));
  for (const e of escritorios ?? []) {
    const cnpj = String(e?.cnpj ?? "");
    const nome = e ? nomeExibicao(e) : cnpj;
    if (!/^\d{14}$/.test(cnpj) || vistos.has(cnpj)) continue;
    vistos.add(cnpj);
    if (e.lead_registro_id && !ignorarConvertidos) { pulados.push({ cnpj, nome, motivo: "já virou parceiro ou lead" }); continue; }
    if (exigirPrincipal && e.cnae_principal && !CNAES_ALVO[String(e.cnae_principal)]) {
      pulados.push({ cnpj, nome, motivo: `conferir: a atividade principal (CNAE ${e.cnae_principal}) não é arquitetura nem design de interiores (pode ser loja ou atacado); se for escritório, use "Virar parceiro" nele` });
      continue;
    }
    // bloqueio confere o e-mail da Receita como veio; o e-mail usado (e o "mesmo e-mail") so o do proprio escritorio
    const bruto = normalizarEmail(e.email), email = emailProprio(e.email);
    const tels = (e.telefones ?? []).map(digitos);
    if ((bruto && bloqueados.has(bruto)) || tels.some((t) => bloqueados.has(t) || bloqueados.has(`55${t}`))) { pulados.push({ cnpj, nome, motivo: "está na lista de bloqueio (pediu para não receber mensagens)" }); continue; }
    if (email && emails.has(email)) { pulados.push({ cnpj, nome, motivo: "mesmo e-mail de outro escritório da seleção" }); continue; }
    const { erros, registro } = montarParceiro(e, hoje);
    if (erros.length) { pulados.push({ cnpj, nome, motivo: erros.join(" ") }); continue; }
    if (cabe <= 0) { pulados.push({ cnpj, nome, motivo: "passou do limite do dia (prospecção 1:1, sem disparo em massa): fica para amanhã" }); continue; }
    if (email) emails.add(email);
    criar.push({ cnpj, registro });
    cabe -= 1;
  }
  return { criar, pulados };
}

/**
 * (Antigo "Virar lead", mantido para consulta.) Monta o registro "lead" do setor vendas a partir de um escritorio.
 * A rota usa montarParceiro: escritorio de arquitetura e parceiro, nao cliente final.
 */
export function montarLead(e) {
  const erros = [];
  if (!e?.cnpj) erros.push("Escritório não encontrado.");
  const telefone = (e?.telefones ?? [])[0] ?? null;
  if (e?.cnpj && !telefone) erros.push("Este escritório não tem telefone na Receita, e o lead do Comercial exige telefone. Ache o telefone e cadastre pelo Contato rápido, ou registre como alvo na Prospecção com o e-mail.");
  if (erros.length) return { erros };
  const nome = nomeExibicao(e);
  const cidade = [e.municipio ? capitalizar(e.municipio) : null, e.bairro ? capitalizar(e.bairro) : null].filter(Boolean).join(" / ");
  const area = ROTULO_AREA[e.area] ?? "Arquitetura/interiores";
  const interesse = [
    `Escritório (${area.toLowerCase()}) encontrado nos dados abertos do CNPJ da Receita Federal${e.competencia ? ` (competência ${e.competencia})` : ""}.`,
    `CNPJ ${formatarCnpj(e.cnpj)}${e.razao_social ? ` · Razão social: ${e.razao_social}` : ""}.`,
    e.logradouro ? `Endereço: ${e.logradouro}${e.bairro ? `, ${e.bairro}` : ""}${e.municipio ? `, ${e.municipio}` : ""}${e.cep ? `, CEP ${e.cep}` : ""}.` : null,
    (e.telefones ?? []).length > 1 ? `Outros telefones: ${e.telefones.slice(1).join(", ")}.` : null,
    e.data_inicio ? `Aberto em ${e.data_inicio.split("-").reverse().join("/")}.` : null,
    "Contato da pessoa a descobrir (o telefone/e-mail da Receita pode ser do contador).",
  ].filter(Boolean).join(" ");
  const dados = { nome_contato: nome.slice(0, 500), telefone, origem: "prospeccao_ativa", tipo_imovel: "outro", campanha_origem: "Dados abertos do CNPJ (Receita Federal)", interesse: interesse.slice(0, 5000) };
  if (e.email) dados.email = e.email;
  if (cidade) dados.cidade = cidade.slice(0, 500);
  return { erros: [], registro: { setor: "vendas", tipo: "lead", titulo: `${nome}${e.municipio ? ` · ${capitalizar(e.municipio)}` : ""}`.slice(0, 200), estado: "novo", responsavel: "sdr", dados } };
}
