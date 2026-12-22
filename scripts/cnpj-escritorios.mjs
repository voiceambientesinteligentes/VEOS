// ESCRITORIOS PELO CNPJ (CSO-17): job mensal (GitHub Actions, .github/workflows/escritorios-cnpj.yml).
// Baixa os dados abertos do CNPJ da Receita Federal, filtra os escritorios de arquitetura (7111-1/00) e design de interiores
// (7410-2/02), CNAE principal OU secundario, situacao ATIVA, da regiao configurada (padrao: SC inteiro), junta razao social e
// porte (Empresas) e o nome do municipio (Municipios) e grava em public.escritorios_cnpj (upsert por CNPJ, idempotente).
// Regras puras em apps/web/js/domain/escritorios_cnpj.js (testadas em tests/web/escritorios_cnpj.test.mjs).
//
// Disco: um .zip por vez (o maior Estabelecimentos tem ~2,4 GB); o CSV NUNCA e extraido para o disco: `unzip -p` manda
// direto para o filtro em streaming, e o .zip e apagado logo depois.
//
// Uso (Node 20+, curl e unzip no PATH):
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/cnpj-escritorios.mjs
// Variaveis opcionais:
//   COMPETENCIA=2026-12            pasta da Receita (padrao: a mais recente publicada)
//   REGIAO_UF=SC                   UF(s), separadas por virgula
//   REGIAO_MUNICIPIOS="Itajaí, Balneário Camboriú"   so estes municipios (padrao: todos da UF)
//   ARQUIVOS=0,1                   so estes Estabelecimentos (0..9); rodada parcial (Empresas: sempre os 10)
//   EMPRESAS_ARQUIVOS=1            so com SEM_GRAVAR=1: le so estes Empresas (teste local rapido)
//   LIMITE_LINHAS=200000           le so as N primeiras linhas de cada Estabelecimentos; rodada parcial
//   SEM_GRAVAR=1                   nao grava no banco: so mostra o resumo (teste local)
//   PASTA_TRABALHO=/tmp/cnpj       onde ficam os .zip temporarios
//   RECEITA_WEBDAV / RECEITA_COMPARTILHAMENTO   endereco do compartilhamento publico da Receita (Nextcloud do SERPRO)
// Rodada parcial nunca marca ninguem como "fora_da_lista".
import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import {
  competenciaMaisRecente, filtrarEstabelecimento, lerLinhaCsv, lerRegiao, linhaParaBanco, passaPreFiltro, textoBusca,
} from "../apps/web/js/domain/escritorios_cnpj.js";

// Endereco atual (conferido em 22/12/2026): a pagina antiga arquivos.receitafederal.gov.br/dados/cnpj/dados_abertos_cnpj/
// virou um compartilhamento publico do Nextcloud (SERPRO+), acessivel por WebDAV com o token do compartilhamento como usuario.
const WEBDAV = process.env.RECEITA_WEBDAV || "https://arquivos.receitafederal.gov.br/public.php/webdav";
const TOKEN = process.env.RECEITA_COMPARTILHAMENTO || "YggdBLfdninEJX9";
const AUTH = `${TOKEN}:`;

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

/** Roda um comando e devolve a saida (texto). */
function executar(cmd, args, { encoding = "utf8" } = {}) {
  return new Promise((ok, falha) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    const out = [], err = [];
    p.stdout.on("data", (b) => out.push(b));
    p.stderr.on("data", (b) => err.push(b));
    p.on("error", falha);
    p.on("close", (code) => (code === 0 ? ok(Buffer.concat(out).toString(encoding)) : falha(new Error(`${cmd} saiu com ${code}: ${Buffer.concat(err).toString().slice(0, 400)}`))));
  });
}

/** Lista as pastas AAAA-MM publicadas (PROPFIND no WebDAV). */
export async function listarCompetencias() {
  const xml = await executar("curl", ["-sS", "--fail", "--retry", "5", "--retry-delay", "10", "-m", "120", "-X", "PROPFIND", "-H", "Depth: 1", "-u", AUTH, `${WEBDAV}/`]);
  return [...xml.matchAll(/<d:href>([^<]+)<\/d:href>/g)].map((m) => decodeURIComponent(m[1]));
}

/** Baixa um arquivo da competencia para a pasta de trabalho (com retomada e novas tentativas). */
async function baixar(competencia, nome, pasta) {
  const destino = join(pasta, nome);
  const t0 = Date.now();
  await executar("curl", ["-sS", "--fail", "-L", "--retry", "8", "--retry-delay", "15", "--retry-all-errors", "-C", "-", "-m", "5400", "-u", AUTH, "-o", destino, `${WEBDAV}/${competencia}/${nome}`]);
  log(`baixado ${nome} em ${Math.round((Date.now() - t0) / 1000)} s`);
  return destino;
}

/** Linhas do CSV de dentro do .zip (latin1), em streaming: `unzip -p` -> readline. */
async function* linhasDoZip(arquivo) {
  const p = spawn("unzip", ["-p", arquivo], { stdio: ["ignore", "pipe", "pipe"] });
  let erro = "";
  p.stderr.on("data", (b) => { erro += b; });
  const fim = new Promise((ok) => p.on("close", ok));
  p.stdout.setEncoding("latin1");
  const rl = createInterface({ input: p.stdout, crlfDelay: Infinity });
  try {
    for await (const l of rl) yield l;
  } finally {
    rl.close();
    if (p.exitCode === null) p.kill();
    const code = await fim;
    // code null/sinal = interrompido por nos (LIMITE_LINHAS); 0 = ok
    if (code !== 0 && code !== null && !p.killed) throw new Error(`unzip ${arquivo} saiu com ${code}: ${erro.slice(0, 300)}`);
  }
}

/**
 * Filtra os estabelecimentos de um fluxo de linhas (async iterable). Acumula em `achados` (Map cnpj -> escritorio).
 * Exportada para o teste local com um CSV pequeno.
 */
export async function filtrarLinhas(linhas, { ufs, municipiosCodigos = null, limite = 0 }, achados = new Map()) {
  let lidas = 0;
  for await (const l of linhas) {
    lidas++;
    if (passaPreFiltro(l, ufs)) {
      const e = filtrarEstabelecimento(lerLinhaCsv(l), { ufs, municipiosCodigos });
      if (e) achados.set(e.cnpj, e);
    }
    if (limite && lidas >= limite) break;
  }
  return { lidas, achados };
}

/** Empresas: razao social e porte so dos CNPJ basicos procurados. */
export async function lerEmpresas(linhas, basicos, mapa = new Map()) {
  for await (const l of linhas) {
    const b = l.slice(1, 9);
    if (!basicos.has(b)) continue;
    const c = lerLinhaCsv(l);
    mapa.set(c[0], { razao_social: c[1], porte: c[5] });
  }
  return mapa;
}

async function supabase(caminho, init = {}) {
  const url = process.env.SUPABASE_URL, chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const r = await fetch(`${url}${caminho}`, { ...init, headers: { apikey: chave, Authorization: `Bearer ${chave}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
  const texto = await r.text();
  if (!r.ok) throw new Error(`Supabase ${r.status} em ${caminho.split("?")[0]}: ${texto.slice(0, 300)}`);
  return texto ? JSON.parse(texto) : null;
}

async function gravar(linhas) {
  let gravados = 0;
  for (let i = 0; i < linhas.length; i += 500) {
    const lote = linhas.slice(i, i + 500);
    for (let tentativa = 1; ; tentativa++) {
      try {
        await supabase("/rest/v1/escritorios_cnpj?on_conflict=cnpj", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(lote) });
        break;
      } catch (e) {
        if (tentativa >= 4) throw e;
        log(`lote ${i / 500 + 1} falhou (${e.message}); tentando de novo`);
        await new Promise((r) => setTimeout(r, 5000 * tentativa));
      }
    }
    gravados += lote.length;
  }
  return gravados;
}

export async function principal(env = process.env) {
  const iniciada = new Date().toISOString();
  const semGravar = env.SEM_GRAVAR === "1";
  if (!semGravar && (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY)) throw new Error("defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (ou SEM_GRAVAR=1 para testar)");
  const regiao = lerRegiao({ ufs: env.REGIAO_UF, municipios: env.REGIAO_MUNICIPIOS });
  const indices = (env.ARQUIVOS ? env.ARQUIVOS.split(",").map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n >= 0 && n <= 9) : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const limite = Math.max(0, Number(env.LIMITE_LINHAS) || 0);
  // Empresas: SEMPRE os 10 arquivos (a razao social de um CNPJ pode estar em qualquer um, sem relacao com o numero do
  // Estabelecimentos); senao uma rodada parcial gravaria razao social vazia por cima da boa. EMPRESAS_ARQUIVOS so para teste local SEM_GRAVAR.
  const indicesEmpresas = env.EMPRESAS_ARQUIVOS && semGravar ? env.EMPRESAS_ARQUIVOS.split(",").map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n >= 0 && n <= 9) : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const completa = indices.length === 10 && !limite;
  const competencia = env.COMPETENCIA || competenciaMaisRecente(await listarCompetencias());
  if (!/^\d{4}-\d{2}$/.test(competencia ?? "")) throw new Error("não achei a competência (pasta AAAA-MM) da Receita");
  const pasta = env.PASTA_TRABALHO || join(tmpdir(), "veos-cnpj");
  mkdirSync(pasta, { recursive: true });
  log(`competência ${competencia} · UF ${regiao.ufs.join(",")}${regiao.municipios.length ? ` · municípios ${regiao.municipios.join(", ")}` : ""} · arquivos ${indices.join(",")}${limite ? ` · até ${limite} linhas cada` : ""}`);

  // 1. Municipios (codigo -> nome) e, se pedido, os codigos da regiao
  const zipMun = await baixar(competencia, "Municipios.zip", pasta);
  const municipios = new Map();
  for await (const l of linhasDoZip(zipMun)) { const [cod, nome] = lerLinhaCsv(l); if (cod) municipios.set(cod, nome); }
  rmSync(zipMun, { force: true });
  let municipiosCodigos = null;
  if (regiao.municipios.length) {
    municipiosCodigos = new Set([...municipios].filter(([, nome]) => regiao.municipios.includes(textoBusca(nome))).map(([cod]) => cod));
    const faltam = regiao.municipios.filter((m) => ![...municipios.values()].some((n) => textoBusca(n) === m));
    if (faltam.length) log(`aviso: municípios não encontrados na tabela da Receita: ${faltam.join(", ")}`);
    if (!municipiosCodigos.size) throw new Error("nenhum município da região foi encontrado na tabela da Receita");
  }

  // 2. Estabelecimentos (um .zip por vez, sem extrair para o disco)
  const achados = new Map();
  let lidas = 0;
  for (const i of indices) {
    const zip = await baixar(competencia, `Estabelecimentos${i}.zip`, pasta);
    try {
      const r = await filtrarLinhas(linhasDoZip(zip), { ufs: regiao.ufs, municipiosCodigos, limite }, achados);
      lidas += r.lidas;
      log(`Estabelecimentos${i}: ${r.lidas.toLocaleString("pt-BR")} linhas lidas · ${achados.size} escritórios até agora`);
    } finally { rmSync(zip, { force: true }); }
  }

  // 3. Empresas (razao social e porte so dos CNPJ basicos achados)
  const basicos = new Set([...achados.values()].map((e) => e.cnpj_basico));
  const empresas = new Map();
  if (basicos.size) {
    for (const i of indicesEmpresas) {
      const zip = await baixar(competencia, `Empresas${i}.zip`, pasta);
      try { await lerEmpresas(linhasDoZip(zip), basicos, empresas); } finally { rmSync(zip, { force: true }); }
      log(`Empresas${i}: ${empresas.size} de ${basicos.size} razões sociais`);
    }
  }

  const agora = new Date().toISOString();
  const linhas = [...achados.values()].map((e) => linhaParaBanco(e, empresas.get(e.cnpj_basico) ?? {}, municipios.get(e.municipio_codigo) ?? null, competencia, agora));
  const resumo = { competencia, regiao, completa, linhas_lidas: lidas, encontrados: linhas.length, com_email: linhas.filter((l) => l.email).length, com_telefone: linhas.filter((l) => l.telefones.length).length };
  if (semGravar) {
    log("SEM_GRAVAR=1: nada foi gravado.", JSON.stringify(resumo));
    return { ...resumo, linhas };
  }

  // 4. Gravar (upsert por CNPJ) e, so na rodada completa, marcar quem saiu da lista
  // quem ficou sem razao social (CNPJ basico nao achado em Empresas) vai sem as colunas razao_social/porte: o upsert nao apaga
  // a que ja estava gravada (cada lote do PostgREST precisa das mesmas colunas, por isso dois grupos)
  const gravados = await gravar(linhas.filter((l) => l.razao_social)) + await gravar(linhas.filter((l) => !l.razao_social).map(({ razao_social: _r, porte: _p, ...l }) => l));
  let sairam = 0;
  if (completa) {
    // so dentro da regiao desta rodada (uma rodada so de algumas cidades nao tira o resto da UF da lista)
    const naRegiao = `&uf=in.(${regiao.ufs.join(",")})${municipiosCodigos ? `&municipio_codigo=in.(${[...municipiosCodigos].join(",")})` : ""}`;
    const r = await supabase(`/rest/v1/escritorios_cnpj?situacao=eq.ativa&competencia=neq.${competencia}${naRegiao}&select=cnpj`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ situacao: "fora_da_lista", atualizado_em: agora }) });
    sairam = Array.isArray(r) ? r.length : 0;
  }
  await supabase("/rest/v1/escritorios_cnpj_rodadas", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ competencia, regiao, completa, linhas_lidas: lidas, encontrados: linhas.length, gravados, sairam, iniciada_em: iniciada }) });
  log(`gravados ${gravados} · saíram da lista ${sairam}`, JSON.stringify(resumo));
  return { ...resumo, gravados, sairam };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch((e) => { console.error(`::error::${e.message}`); process.exit(1); });
}

