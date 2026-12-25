// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/mercado.js - nao editar a mao.
// BASE DE MERCADO (sem E/S): responde "quantos escritorios existem em tal cidade" pela lista da Receita Federal (CNPJ ativo) somada
// aos achados das pesquisas, sempre com fonte e data. Nunca pela quantidade de resultados de uma busca (DEM-00009/00010).
import { capitalizar, normalizarEmail, semAcento, textoBusca } from "./escritorios_cnpj.js";

export const SEGMENTOS = { arquitetura: "Arquitetura", interiores: "Design de interiores", construtora: "Construtora", incorporadora: "Incorporadora", loja: "Loja", outro: "Outro" };
export const MAX_ACHADOS = 200;
const COM_RECEITA = { arquitetura: "7111-1/00 (arquitetura)", interiores: "7410-2/02 (design de interiores)" };
const APELIDOS = { BC: "BALNEARIO CAMBORIU", "B CAMBORIU": "BALNEARIO CAMBORIU", BALNEARIO: "BALNEARIO CAMBORIU", "BAL CAMBORIU": "BALNEARIO CAMBORIU", FLORIPA: "FLORIANOPOLIS", "PORTO BELO SC": "PORTO BELO" };

/** Nome da cidade como a Receita escreve: maiusculas, sem acento. */
export const nomeMunicipio = (s) => semAcento(s).toUpperCase().replace(/[^A-Z ]+/g, " ").replace(/\s+/g, " ").trim();

/** Acha as cidades citadas num texto livre ("quantos escritorios em BC e Itajai?"). lista = nomes da Receita. */
export function acharMunicipios(texto, lista) {
  let resto = ` ${nomeMunicipio(texto)} `;
  const achados = [];
  const pega = (procurado, nome) => { const alvo = ` ${procurado} `, onde = resto.indexOf(alvo); if (onde < 0) return; achados.push([onde, nome]); resto = resto.replaceAll(alvo, ` ${"#".repeat(procurado.length)} `); };
  for (const nome of [...new Set(lista)].filter(Boolean).sort((a, b) => b.length - a.length)) pega(nome, nome);
  for (const [apelido, nome] of Object.entries(APELIDOS)) if (lista.includes(nome)) pega(apelido, nome);
  return [...new Set(achados.sort((a, b) => a[0] - b[0]).map(([, n]) => n))];
}

const curto = (v, max) => { const s = String(v ?? "").replace(/\s+/g, " ").trim(); return s ? s.slice(0, max) : null; };
export const perfilInstagram = (v) => { const m = /^(?:https?:\/\/(?:www\.)?instagram\.com\/)?@?([A-Za-z0-9_.]{2,40})\/?(?:\?.*)?$/.exec(String(v ?? "").trim()); return m ? m[1].toLowerCase() : null; };

/** Um achado vindo da IA/planilha -> linha da tabela, ou { erro }. */
export function normalizarAchado(a = {}, { segmento = "arquitetura", municipios = [], municipio = "", fonte = "", fonte_url = "" } = {}) {
  const nome = curto(a.nome, 200), cidade = nomeMunicipio(a.municipio || a.cidade || municipio);
  if (!nome || nome.length < 2) return { erro: "sem nome" };
  if (!cidade) return { erro: `${nome}: falta a cidade` };
  const mun = municipios.includes(cidade) ? cidade : acharMunicipios(cidade, municipios)[0] ?? cidade;
  const f = curto(a.fonte || fonte, 200);
  if (!f) return { erro: `${nome}: falta a fonte (onde foi visto)` };
  const cnpj = String(a.cnpj ?? "").replace(/\D/g, ""), url = curto(a.fonte_url || fonte_url, 500), site = curto(a.site, 300);
  const seg = a.segmento && SEGMENTOS[a.segmento] ? a.segmento : segmento;
  return { linha: { segmento: SEGMENTOS[seg] ? seg : "outro", nome, nome_busca: textoBusca(nome).slice(0, 200) || nome.toLowerCase(), municipio: mun, base_confirmada: a.base_confirmada !== false && a.base_confirmada !== "nao",
    cnpj: cnpj.length === 14 ? cnpj : null, instagram: perfilInstagram(a.instagram), site: site && /^https?:\/\//i.test(site) ? site : site && /^[\w-]+(\.[\w-]+)+/.test(site) ? `https://${site}` : null,
    email: normalizarEmail(a.email), telefone: curto(a.telefone, 40), bairro: curto(a.bairro, 120), fonte: f, fonte_url: url && /^https?:\/\//i.test(url) ? url : null } };
}

/** Palavras que nao distinguem um escritorio do outro. */
const GENERICAS = new Set(["arquitetura", "arquitetos", "arquiteta", "arquiteto", "arq", "arch", "archi", "studio", "estudio", "atelier", "escritorio", "interiores", "design", "designer", "designers", "engenharia", "e", "de", "da", "do", "ltda", "me", "epp", "associados", "projetos", "urbanismo", "construcao", "construcoes"]);
/** O achado ja esta na lista da Receita da mesma cidade? Por CNPJ, e-mail ou nome (com pelo menos uma palavra propria). null se nao da para ter certeza. */
export function casarComReceita(achado, escritorios) {
  if (achado.cnpj) return escritorios.find((e) => e.cnpj === achado.cnpj)?.cnpj ?? achado.cnpj;
  if (achado.email) { const e = escritorios.filter((x) => String(x.email ?? "").toLowerCase() === achado.email); if (e.length === 1) return e[0].cnpj; }
  const proprias = achado.nome_busca.split(/[ .]+/).filter((p) => p.length > 1 && !GENERICAS.has(p));
  if (!proprias.length || proprias.join("").length < 4) return null;
  const casam = escritorios.filter((e) => { const nomes = ` ${textoBusca(e.nome_fantasia, e.razao_social).replace(/\./g, " ")} `; return proprias.every((p) => nomes.includes(` ${p} `)); });
  return casam.length === 1 ? casam[0].cnpj : null;
}

const n = (v) => Number(v ?? 0).toLocaleString("pt-BR");
const mesAno = (c) => (/^\d{4}-\d{2}$/.test(c ?? "") ? `${c.slice(5)}/${c.slice(0, 4)}` : null);
/** A Receita escreve sem acento; as cidades da regiao aparecem com o nome certo. */
const COM_ACENTO = { "BALNEARIO CAMBORIU": "Balneário Camboriú", CAMBORIU: "Camboriú", ITAJAI: "Itajaí", FLORIANOPOLIS: "Florianópolis", "BALNEARIO PICARRAS": "Balneário Piçarras", "JARAGUA DO SUL": "Jaraguá do Sul", CRICIUMA: "Criciúma", CHAPECO: "Chapecó", "SAO JOSE": "São José", PALHOCA: "Palhoça", GASPAR: "Gaspar", TIJUCAS: "Tijucas" };
export const nomeBonito = (m) => COM_ACENTO[m] ?? capitalizar(m);
/** Frase pronta por cidade + o que a contagem inclui e o que fica de fora. */
export function respostaDeMercado(resumo, segmento = "arquitetura") {
  const oficial = COM_RECEITA[segmento];
  const cidades = resumo.map((c) => {
    const r = c.receita ?? {}, a = c.achados ?? {}, partes = [];
    if (oficial) partes.push(`${n(r.principal)} com CNPJ ativo e ${segmento === "interiores" ? "design de interiores" : "arquitetura"} como atividade principal (Receita Federal${mesAno(r.competencia) ? `, ${mesAno(r.competencia)}` : ""})`);
    if (oficial && r.secundaria) partes.push(`mais ${n(r.secundaria)} com essa atividade como secundária`);
    if (a.fora_da_receita) partes.push(`${n(a.fora_da_receita)} achado${a.fora_da_receita > 1 ? "s" : ""} em pesquisa sem correspondência certa na Receita (até ${String(a.ultima).split("-").reverse().join("/")})`);
    if (a.sede_nao_confirmada) partes.push(`${n(a.sede_nao_confirmada)} que atua${a.sede_nao_confirmada > 1 ? "m" : ""} na cidade, sede não confirmada`);
    return { cidade: nomeBonito(c.municipio), resposta: `${nomeBonito(c.municipio)}: ${partes.length ? partes.join("; ") : "nenhum registro nesta base"}.`, minimo_conhecido: oficial ? Number(r.principal ?? 0) : Number(a.total ?? 0), ...c, municipio: undefined };
  });
  return { cidades, minimo_conhecido_total: cidades.reduce((t, c) => t + c.minimo_conhecido, 0),
    como_ler: [oficial ? `Receita: empresas com CNPJ ativo no CNAE ${oficial}. Não entram arquitetos autônomos sem CNPJ; para eles a fonte é o CAU (diga a data).` : "Este segmento só tem os achados das pesquisas: é um mínimo conhecido, não o total.",
      "Os achados sem correspondência podem repetir alguém da Receita registrado com outro nome: não some como certeza.", "Responda com a fonte e a data."] };
}
