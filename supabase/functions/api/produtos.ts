// CATALOGO DE PRODUTOS na funcao "api" (catalogo proprio do VEOS; fotos no Storage privado).
//   GET  /produtos?busca=&situacao=&revisar=1&pagina=   lista com miniatura (URL assinada)
//   GET  /produtos/vitrine?busca=                        busca leve (codigo, nome, se tem foto) para a IA por produto em e-mail
//   GET  /produtos/revisao                               duplicados possiveis e agrupamentos a conferir
//   GET|POST /produtos/mesclagem                         catalogo unico com os itens do Zoho (previa | gravar, so direcao)
//   GET  /produtos/:id                                   ficha completa (fontes, ficha tecnica, compras, vinculos, historico)
//   POST /produtos                                       produto novo do VEOS (codigo PRD automatico): {nome, marca?, modelo?, unidade?, tipo?, categoria?,
//                                                        custo?, preco_venda? (so direcao), descricao?, ficha? (lista [{atributo, valor}] ou texto "Atributo: valor" por linha)}
//   POST /produtos/:id/foto                              {imagem: "data:image/...;base64,..."}  foto (JPEG, PNG ou WebP ate 2 MB) no bucket "produtos"
//   POST /produtos/:id                                   {nome?, marca?, modelo?, descricao?, categoria?, unidade?, situacao?, observacao?}
//   POST /produtos/:id/preco                             {campo: custo_ultimo|preco_venda, valor|null, motivo}
//   POST /produtos/vinculos/:vid                         {situacao: confirmado|descartado, preferencia?: novo|antigo|ambos}
//   GET  /produtos/pendentes?situacao=                   produtos que entraram em orcamentos sem cadastro (desde 06/10/2026)
//   POST /produtos/pendentes/:id                         {acao: cadastrar (nome, marca, modelo, unidade, categoria, descricao) | ligar (produto_id) | dispensar (motivo)}
// Alcada (proposta BIB, ate decisao do fundador): custo -> direcao, financas e operacoes;
// preco de venda e decisao de duplicados -> so direcao. Toda mudanca de preco fica no historico.
// deno-lint-ignore-file no-explicit-any
import { HttpError, lerCorpo, type Membro, registrarAcesso, SERVICE, servico, URL_BASE } from "../_shared/banco.ts";
import { planoMesclagem } from "../_shared/dominio/catalogo_unico.js";
import { nomeNaVitrine } from "../_shared/dominio/email_visual.js";
import { ehTeste, idsTeste } from "../_shared/teste.ts";

const VER = ["direcao", "vendas", "operacoes", "financas"];
const CADASTRAR = ["direcao", "operacoes"];
// Mesmos nomes de CATEGORIAS em domain/catalogo_unico.js (o catalogo unico classifica os itens do Zoho com eles).
export const CATEGORIAS_CATALOGO = ["Automação", "Iluminação", "Cortinas e persianas", "Áudio", "Vídeo e home theater", "Rede e Wi-Fi", "Segurança e acesso", "Infraestrutura elétrica", "Serviços", "Outros"];
export const UNIDADES = ["un", "m", "cx", "kit", "par", "rolo", "pc", "h", "serviço"];
const FOTO_MAX = 2 * 1024 * 1024;

/** Busca sem acento e sem maiusculas (igual a public.texto_busca do banco, que mantem produtos.busca_norm). */
export const normalizarBusca = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Palavras da busca ja normalizadas e seguras para o filtro do PostgREST (no maximo 5). */
export function palavrasDaBusca(busca: unknown, minimo = 1): string[] {
  return normalizarBusca(busca).replace(/[^a-z0-9./+-]+/g, " ").split(/\s+/).map((w) => w.replace(/^[./+-]+|[./+-]+$/g, ""))
    .filter((w) => w.length >= minimo && !PALAVRAS_VAZIAS.has(w)).slice(0, 5);
}
/** Filtro "todas as palavras" em busca_norm (nome, marca, modelo, codigo, categoria e item do Zoho, sem acento). */
export const filtroBusca = (palavras: string[]) => palavras.map((w) => `&busca_norm=like.*${encodeURIComponent(w)}*`).join("");

const dinheiro = (v: unknown): number | null | undefined => {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  const s = String(v).trim();
  // "1.500" (sem virgula, grupos de 3) e milhar no padrao brasileiro: R$ 1.500,00, nunca R$ 1,50
  const n = /,\d{1,2}$/.test(s) ? Number(s.replace(/\./g, "").replace(",", ".")) : /^\d{1,3}(\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, "")) : Number(s);
  return Number.isFinite(n) && /^[\d.,]+$/.test(s) ? Math.round(n * 100) / 100 : NaN;
};

/** Ficha tecnica: lista [{atributo, valor}] ou texto com uma linha "Atributo: valor" por atributo. */
export function fichaDe(v: unknown): { atributo: string; valor: string | null }[] {
  const linhas: { atributo: string; valor: string | null }[] = Array.isArray(v)
    ? v.map((x) => ({ atributo: String((x as Record<string, unknown>)?.atributo ?? "").trim(), valor: (x as Record<string, unknown>)?.valor == null ? null : String((x as Record<string, unknown>).valor).trim() }))
    : String(v ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
      const i = l.search(/[:=]/);
      return i > 0 ? { atributo: l.slice(0, i).trim(), valor: l.slice(i + 1).trim() || null } : { atributo: "Observação", valor: l };
    });
  return linhas.filter((x) => x.atributo).slice(0, 60).map((x) => ({ atributo: x.atributo.slice(0, 80), valor: x.valor ? x.valor.slice(0, 300) : null }));
}

/** Produto novo do VEOS: valida e normaliza (o codigo PRD sai do banco). */
export function normalizarProdutoNovo(e: Record<string, unknown> = {}) {
  const erros: string[] = [];
  const nome = txt(e.nome, 200);
  if (!nome || nome.length < 2) erros.push("Informe o nome do produto.");
  const tipo = e.tipo === "servico" ? "servico" : "produto";
  const categoria = txt(e.categoria, 80);
  if (categoria && !CATEGORIAS_CATALOGO.includes(categoria)) erros.push(`Categoria inválida: use ${CATEGORIAS_CATALOGO.join(", ")}.`);
  const unidade = txt(e.unidade, 20) ?? (tipo === "servico" ? "serviço" : "un");
  const custo = dinheiro(e.custo), preco_venda = dinheiro(e.preco_venda);
  if (Number.isNaN(custo) || (typeof custo === "number" && custo <= 0)) erros.push("Custo inválido (use 1234,56; vazio = sem custo).");
  if (Number.isNaN(preco_venda) || (typeof preco_venda === "number" && preco_venda <= 0)) erros.push("Preço de venda inválido (use 1234,56; vazio = sem preço).");
  const dados = {
    nome, marca: txt(e.marca, 120), modelo: txt(e.modelo, 120), unidade, tipo, categoria: categoria ?? (tipo === "servico" ? "Serviços" : null),
    custo: typeof custo === "number" && !Number.isNaN(custo) ? custo : null, preco_venda: typeof preco_venda === "number" && !Number.isNaN(preco_venda) ? preco_venda : null,
    descricao: txt(e.descricao, 5000), ficha: fichaDe(e.ficha),
  };
  return { dados, erros };
}

/** Foto enviada pela tela (data URL ou base64 puro): so JPEG, PNG ou WebP de verdade (pelos primeiros bytes), ate 2 MB. */
export function lerFoto(v: unknown): { bytes: Uint8Array; tipo: string; ext: string } {
  const s = String(v ?? "").trim();
  const m = /^data:([a-z/+-]+);base64,(.*)$/s.exec(s);
  const b64 = (m ? m[2] : s).replace(/\s+/g, "");
  if (!b64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw new HttpError(400, "envie a foto como imagem (JPEG, PNG ou WebP)");
  if (Math.floor(b64.length * 3 / 4) > FOTO_MAX + 3) throw new HttpError(413, "foto acima de 2 MB: reduza a imagem e envie de novo");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (bytes.length > FOTO_MAX) throw new HttpError(413, "foto acima de 2 MB: reduza a imagem e envie de novo");
  const ini = (...x: number[]) => x.every((n, i) => bytes[i] === n);
  if (ini(0xff, 0xd8, 0xff)) return { bytes, tipo: "image/jpeg", ext: "jpg" };
  if (ini(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { bytes, tipo: "image/png", ext: "png" };
  if (ini(0x52, 0x49, 0x46, 0x46) && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return { bytes, tipo: "image/webp", ext: "webp" };
  throw new HttpError(400, "a foto precisa ser JPEG, PNG ou WebP");
}

/** Produto cadastrado por robo de teste nao aparece para quem usa o VEOS de verdade (o robo ve tudo). */
async function semTeste(eu: Membro) {
  if (ehTeste(eu)) return "";
  const ids = await idsTeste();
  return ids.length ? `&or=(criado_por.is.null,criado_por.not.in.(${ids.join(",")}))` : "";
}
/**
 * Escrita num produto por id conferindo o mundo (robo de teste x real): o robo so mexe no produto que ele mesmo cadastrou
 * (403, a mesma regra da foto); produto de robo nao existe para quem usa de verdade (404).
 */
async function produtoDoMundo(eu: Membro, id: string) {
  const [p] = await servico(`/rest/v1/produtos?id=eq.${id}&select=id,criado_por`);
  if (!p) throw new HttpError(404, "produto inexistente");
  if (ehTeste(eu)) {
    if (p.criado_por !== eu.user_id) throw new HttpError(403, "usuário de teste só altera produto que ele mesmo cadastrou");
  } else if (p.criado_por && (await idsTeste()).includes(p.criado_por)) throw new HttpError(404, "produto inexistente");
  return p;
}
const PALAVRAS_VAZIAS = new Set(["de", "da", "do", "das", "dos", "e", "com", "para", "em", "no", "na", "um", "uma", "o", "a", "os", "as"]);
const CUSTO = ["direcao", "financas", "operacoes"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;
const MONEY_RE = /^\d{1,12}(\.\d{1,2})?$/;
const txt = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const exigir = (eu: Membro, papeis: string[]) => { if (!papeis.includes(eu.papel)) throw new HttpError(403, "seu perfil não pode fazer esta operação no catálogo"); };

/** URLs assinadas (10 min) para varias fotos de uma vez. */
async function assinar(caminhos: (string | null)[]) {
  const lista = [...new Set(caminhos.filter(Boolean))] as string[];
  if (!lista.length) return new Map<string, string>();
  const r = await fetch(`${URL_BASE}/storage/v1/object/sign/produtos`, {
    method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 600, paths: lista }),
  });
  const d = await r.json().catch(() => []);
  return new Map((Array.isArray(d) ? d : []).filter((x: { signedURL?: string }) => x.signedURL).map((x: { path: string; signedURL: string }) => [x.path, `${URL_BASE}/storage/v1${x.signedURL}`]));
}

export async function rotearProdutos(req: Request, partes: string[], eu: Membro) {
  const [, a, b] = partes;
  const post = req.method === "POST";
  const chave = req.headers.get("Idempotency-Key") ?? "";
  if (post && !CHAVE_RE.test(chave)) throw new HttpError(400, "Idempotency-Key obrigatorio");
  // a foto chega em base64 (ate ~2,7 MB de texto): le o corpo aqui, fora do limite de 64 KB do lerCorpo
  const ehFoto = post && Boolean(a && UUID_RE.test(a)) && b === "foto";
  const corpo = post && !ehFoto ? ((await lerCorpo(req)) ?? {}) : {};
  const q = new URL(req.url).searchParams;

  // busca leve para a IA e o MCP citarem ou mostrarem um produto num e-mail (sem custo nem preco)
  if (!post && a === "vitrine") {
    exigir(eu, [...VER, "marketing", "posvenda", "secretaria"]);
    const palavras = palavrasDaBusca(q.get("busca"), 2).slice(0, 4);
    if (!palavras.length) throw new HttpError(400, "diga o que procurar (ex.: sensor de presença, fechadura, projetor)");
    const lista = await servico(`/rest/v1/produtos?situacao=eq.ativo${filtroBusca(palavras)}${await semTeste(eu)}&select=codigo,nome,marca,modelo,categoria,imagem&order=codigo&limit=12`);
    return {
      produtos: lista.map((p: { codigo: string; nome: string; marca: string | null; modelo: string | null; categoria: string | null; imagem: string | null }) => ({
        codigo: p.codigo, nome: p.nome, nome_no_email: nomeNaVitrine(p.nome), marca: p.marca, modelo: p.modelo, categoria: p.categoria, tem_foto: Boolean(p.imagem),
      })),
      dica: lista.length ? "para mostrar no e-mail com foto, passe produtos=[{codigo, destaque}] ao preparar o e-mail" : "nada encontrado: tente outra palavra (ex.: a marca ou o tipo do produto)",
    };
  }
  exigir(eu, VER);

  // ---------------------------------------------------------------- catalogo unico (COO-04): previa e mesclagem dos itens do Zoho
  //   GET  /produtos/mesclagem     o que ja esta ligado, o que vira produto novo, o que precisa de revisao (todos que veem o catalogo)
  //   POST /produtos/mesclagem     grava a mesclagem (so a direcao): produto completo com ficha, categoria, custo e preco do Zoho
  if (a === "mesclagem" && !b) {
    const [itens, produtos, vinculos] = await Promise.all([
      servico("/rest/v1/zoho_registros?produto=eq.books&modulo=eq.items&select=zoho_id,nome,excluido,dados&limit=10000"),
      servico("/rest/v1/produtos?select=id,codigo,nome,modelo,zoho_item_id,situacao&limit=10000"),
      servico("/rest/v1/produto_vinculos_zoho?select=produto_id,zoho_item_id,situacao&limit=10000"),
    ]);
    const plano = planoMesclagem({ itens, produtos, vinculos });
    if (!post) {
      return {
        resumo: plano.resumo, pode_mesclar: eu.papel === "direcao",
        novos: plano.novos.slice(0, 40).map((n: any) => ({ nome: n.nome, tipo: n.tipo, situacao: n.situacao, repetidos: n.repetidos?.length ?? 0 })),
        parecidos: plano.parecidos.slice(0, 40).map((x: any) => ({ nome: x.nome, codigo: x.codigo, evidencia: x.evidencia })),
        ligar: plano.ligar.slice(0, 40),
      };
    }
    exigir(eu, ["direcao"]);
    if (plano.resumo.pronto) return { ...plano.resumo, mensagem: "Nada a mesclar: o catálogo já tem todos os itens do Zoho." };
    const feito = await servico("/rest/v1/rpc/catalogo_mesclar_zoho", { method: "POST", body: JSON.stringify({ p: { ligar: plano.ligar, parecidos: plano.parecidos, novos: plano.novos }, p_usuario: eu.user_id }) });
    await registrarAcesso(eu.user_id, "produtos:mesclagem", "edicao").catch(() => {});
    return { ...feito, antes: plano.resumo };
  }

  if (!post && !a) {
    // busca sem depender de acento ("presenca" acha "Presença"), por nome, marca, modelo, codigo ou categoria: todas as palavras
    const pagina = Math.max(1, Math.min(200, Number(q.get("pagina") ?? 1) || 1));
    const filtros = [
      filtroBusca(palavrasDaBusca((q.get("busca") ?? "").slice(0, 60))),
      ["ativo", "inativo", "revisar", "excluido"].includes(q.get("situacao") ?? "") ? `&situacao=eq.${q.get("situacao")}` : "&situacao=neq.excluido", // excluidos so quando pedidos
      await semTeste(eu),
    ].join("");
    const r = await fetch(`${URL_BASE}/rest/v1/produtos?select=id,codigo,nome,marca,modelo,unidade,tipo,situacao,custo_ultimo,custo_data,preco_venda,imagem,zoho_item_id,origem${filtros}&order=codigo&limit=60&offset=${(pagina - 1) * 60}`, {
      headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, Prefer: "count=exact" },
    });
    if (!r.ok) throw new HttpError(502, "falha ao ler o catálogo");
    const total = Number((r.headers.get("content-range") ?? "*/0").split("/")[1]) || 0;
    const produtos = await r.json();
    const [fotos, revisar] = await Promise.all([
      assinar(produtos.map((p: { imagem: string | null }) => p.imagem)),
      produtos.length ? servico(`/rest/v1/produto_vinculos_zoho?situacao=eq.a_revisar&produto_id=in.(${produtos.map((p: { id: string }) => p.id).join(",")})&select=produto_id&limit=1000`) : Promise.resolve([]),
    ]);
    const nRev = new Map<string, number>();
    for (const v of revisar) nRev.set(v.produto_id, (nRev.get(v.produto_id) ?? 0) + 1);
    return {
      total, pagina, produtos: produtos.map((p: { id: string; imagem: string | null }) => ({ ...p, foto: p.imagem ? fotos.get(p.imagem) ?? null : null, duplicados_a_revisar: nRev.get(p.id) ?? 0 })),
      pode_cadastrar: CADASTRAR.includes(eu.papel), pode_custo: CUSTO.includes(eu.papel), pode_preco: eu.papel === "direcao", categorias: CATEGORIAS_CATALOGO, unidades: UNIDADES,
    };
  }
  // ---------------------------------------------------------------- produto novo do VEOS (codigo PRD automatico)
  if (post && !a) {
    exigir(eu, CADASTRAR);
    const { dados, erros } = normalizarProdutoNovo(corpo);
    if (erros.length) throw new HttpError(400, erros.join(" "));
    if (dados.preco_venda !== null && eu.papel !== "direcao") throw new HttpError(403, "só a direção define o preço de venda (alçada): deixe o preço em branco");
    if (dados.custo !== null && !CUSTO.includes(eu.papel)) throw new HttpError(403, "seu perfil não registra custo");
    const r = await servico("/rest/v1/rpc/produto_criar", { method: "POST", body: JSON.stringify({ p: { ...dados, chave: `${eu.user_id}:${chave}` }, p_usuario: eu.user_id }) });
    await registrarAcesso(eu.user_id, `produtos:criar:${r?.codigo ?? ""}`, "edicao").catch(() => {});
    return r;
  }
  if (ehFoto) {
    exigir(eu, CADASTRAR);
    const raw = await req.text();
    if (raw.length > 3_000_000) throw new HttpError(413, "foto acima de 2 MB: reduza a imagem e envie de novo");
    let entrada: Record<string, unknown>;
    try { entrada = JSON.parse(raw); } catch { throw new HttpError(400, "JSON invalido"); }
    const foto = lerFoto(entrada?.imagem);
    const [p] = await servico(`/rest/v1/produtos?id=eq.${a}&select=id,codigo,imagem,criado_por`);
    if (!p) throw new HttpError(404, "produto inexistente");
    if (ehTeste(eu) && p.criado_por !== eu.user_id) throw new HttpError(403, "usuário de teste só troca a foto de produto que ele mesmo cadastrou");
    const caminho = `${p.codigo}.${foto.ext}`;
    const up = await fetch(`${URL_BASE}/storage/v1/object/produtos/${caminho}`, {
      method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": foto.tipo, "x-upsert": "true" }, body: foto.bytes,
    });
    if (!up.ok) { console.error("foto do produto: storage", up.status, (await up.text()).slice(0, 200)); throw new HttpError(502, "falha ao guardar a foto"); }
    await servico(`/rest/v1/produtos?id=eq.${a}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ imagem: caminho, atualizado_em: new Date().toISOString() }) });
    // a foto antiga com outra extensao sai do armazenamento (nao fica arquivo orfao)
    if (p.imagem && p.imagem !== caminho && p.imagem.startsWith(`${p.codigo}.`)) {
      await fetch(`${URL_BASE}/storage/v1/object/produtos`, { method: "DELETE", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: [p.imagem] }) }).catch(() => {});
    }
    const url = (await assinar([caminho])).get(caminho) ?? null;
    return { ok: true, imagem: caminho, foto: url };
  }
  if (!post && a === "revisao") {
    const [vinc, agrup] = await Promise.all([
      servico("/rest/v1/produto_vinculos_zoho?situacao=eq.a_revisar&select=id,relacao,evidencia,zoho_item_id,produto:produtos(id,codigo,nome,imagem,custo_ultimo)&order=produto_id&limit=1000"),
      servico("/rest/v1/produtos?situacao=eq.revisar&select=id,codigo,nome,imagem&order=codigo&limit=500"),
    ]);
    const zids = [...new Set(vinc.map((v: { zoho_item_id: string }) => v.zoho_item_id))] as string[];
    const zoho = zids.length ? await servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.items&zoho_id=in.(${zids.map((x) => `"${x}"`).join(",")})&select=zoho_id,nome,sku:dados->>sku,compra:dados->>purchase_rate,venda:dados->>rate`) : [];
    const zm = new Map(zoho.map((z: { zoho_id: string }) => [z.zoho_id, z]));
    const fotos = await assinar([...vinc.map((v: { produto: { imagem: string } }) => v.produto?.imagem), ...agrup.map((p: { imagem: string }) => p.imagem)]);
    return {
      vinculos: vinc.map((v: Record<string, any>) => ({ ...v, zoho: zm.get(v.zoho_item_id) ?? null, foto: fotos.get(v.produto?.imagem) ?? null })),
      agrupamentos: agrup.map((p: Record<string, any>) => ({ ...p, foto: fotos.get(p.imagem) ?? null })),
    };
  }
  if (!post && a === "pendentes") {
    // le os orcamentos do espelho antes de mostrar (a fila tambem e atualizada pela vigia)
    const leitura = await servico("/rest/v1/rpc/cadastro_pendente_atualizar", { method: "POST", body: "{}" });
    const situacao = ["pendente", "cadastrado", "dispensado"].includes(q.get("situacao") ?? "") ? q.get("situacao") : "pendente";
    const [itens, contagem] = await Promise.all([
      servico(`/rest/v1/cadastro_pendente?situacao=eq.${situacao}&select=id,chave,zoho_item_id,nome,unidade,motivo,primeiro_orcamento,primeiro_em,orcamentos,ocorrencias,ultimo_preco_venda,situacao,motivo_dispensa,resolvido_em,produto:produtos(id,codigo,nome)&order=ocorrencias.desc,primeiro_em.desc&limit=500`),
      servico("/rest/v1/cadastro_pendente?select=situacao&limit=10000"),
    ]);
    const total = (s: string) => contagem.filter((x: { situacao: string }) => x.situacao === s).length;
    return { situacao, itens, totais: { pendente: total("pendente"), cadastrado: total("cadastrado"), dispensado: total("dispensado") }, leitura,
      desde: "2026-10-06", pode_resolver: ["direcao", "operacoes"].includes(eu.papel) };
  }
  if (post && a === "pendentes" && b && /^\d{1,12}$/.test(b)) {
    exigir(eu, ["direcao", "operacoes"]);
    const acao = String(corpo.acao ?? "");
    if (acao === "cadastrar") {
      const dados: Record<string, string | null> = {};
      for (const [k, max] of [["nome", 200], ["marca", 120], ["modelo", 120], ["unidade", 20], ["categoria", 80], ["descricao", 5000]] as const) dados[k] = txt(corpo[k], max);
      return await servico("/rest/v1/rpc/cadastro_pendente_cadastrar", { method: "POST", body: JSON.stringify({ p_id: Number(b), p_dados: dados, p_usuario: eu.user_id }) });
    }
    if (acao === "ligar") {
      if (!UUID_RE.test(String(corpo.produto_id ?? ""))) throw new HttpError(400, "escolha o produto do catálogo");
      return await servico("/rest/v1/rpc/cadastro_pendente_ligar", { method: "POST", body: JSON.stringify({ p_id: Number(b), p_produto: corpo.produto_id, p_usuario: eu.user_id }) });
    }
    if (acao === "dispensar") return await servico("/rest/v1/rpc/cadastro_pendente_dispensar", { method: "POST", body: JSON.stringify({ p_id: Number(b), p_motivo: txt(corpo.motivo, 500), p_usuario: eu.user_id }) });
    throw new HttpError(400, "ação: cadastrar, ligar ou dispensar");
  }
  if (!post && a && UUID_RE.test(a)) {
    const [[p], fontes, compras, vinculos, historico] = await Promise.all([
      servico(`/rest/v1/produtos?id=eq.${a}&select=*`),
      servico(`/rest/v1/produto_fontes?produto_id=eq.${a}&select=*&order=ultima_compra.desc.nullslast`),
      servico(`/rest/v1/produto_compras_origem?produto_id=eq.${a}&select=*&order=data.desc&limit=200`),
      servico(`/rest/v1/produto_vinculos_zoho?produto_id=eq.${a}&select=*`),
      servico(`/rest/v1/produto_precos_historico?produto_id=eq.${a}&select=campo,de,para,motivo,origem,em,usuario&order=id.desc&limit=100`),
    ]);
    // produto cadastrado por robo de teste nao existe para quem usa de verdade (o robo ve tudo, como na lista)
    if (!p || (!ehTeste(eu) && p.criado_por && (await idsTeste()).includes(p.criado_por))) throw new HttpError(404, "produto inexistente");
    const zids = vinculos.map((v: { zoho_item_id: string }) => v.zoho_item_id);
    const [zoho, fotos, membros] = await Promise.all([
      zids.length ? servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.items&zoho_id=in.(${zids.map((x: string) => `"${x}"`).join(",")})&select=zoho_id,nome,sku:dados->>sku,compra:dados->>purchase_rate,venda:dados->>rate`) : [],
      assinar([p.imagem, ...fontes.map((f: { imagem: string | null }) => f.imagem)]),
      servico("/rest/v1/membros?select=user_id,nome"),
    ]);
    const zm = new Map(zoho.map((z: { zoho_id: string }) => [z.zoho_id, z]));
    const nome = new Map(membros.map((m: { user_id: string; nome: string }) => [m.user_id, m.nome]));
    return {
      produto: { ...p, foto: p.imagem ? fotos.get(p.imagem) ?? null : null },
      fontes: fontes.map((f: { imagem: string | null }) => ({ ...f, foto: f.imagem ? fotos.get(f.imagem) ?? null : null })),
      compras, historico: historico.map((x: { usuario: string | null }) => ({ ...x, quem: x.usuario ? nome.get(x.usuario) ?? "—" : "importação" })),
      vinculos: vinculos.map((v: { zoho_item_id: string }) => ({ ...v, zoho: zm.get(v.zoho_item_id) ?? null })),
      pode: { custo: CUSTO.includes(eu.papel), preco: eu.papel === "direcao", editar: CADASTRAR.includes(eu.papel), foto: CADASTRAR.includes(eu.papel), duplicados: eu.papel === "direcao" },
      categorias: CATEGORIAS_CATALOGO,
    };
  }
  if (post && a === "vinculos" && b && /^\d{1,12}$/.test(b)) {
    exigir(eu, ["direcao"]);
    // decidir duplicado de produto real e coisa de gente: robo de teste nao decide
    if (ehTeste(eu)) throw new HttpError(403, "usuário de teste não decide duplicados do catálogo");
    return await servico("/rest/v1/rpc/produto_vinculo_decidir", { method: "POST", body: JSON.stringify({ p_vinculo: Number(b), p_situacao: txt(corpo.situacao, 20), p_preferencia: txt(corpo.preferencia, 10), p_usuario: eu.user_id }) });
  }
  if (post && a && UUID_RE.test(a) && b === "preco") {
    const campo = String(corpo.campo);
    if (campo === "preco_venda") exigir(eu, ["direcao"]);
    else if (campo === "custo_ultimo") exigir(eu, CUSTO);
    else throw new HttpError(400, "campo: custo_ultimo ou preco_venda");
    await produtoDoMundo(eu, a); // antes de validar o valor: robo nao toca produto real
    if (corpo.valor !== null && !MONEY_RE.test(String(corpo.valor))) throw new HttpError(400, "valor inválido (use 1234.56; vazio = sem valor)");
    return await servico("/rest/v1/rpc/produto_preco", { method: "POST", body: JSON.stringify({ p_produto: a, p_campo: campo, p_valor: corpo.valor, p_motivo: txt(corpo.motivo, 500), p_usuario: eu.user_id }) });
  }
  if (post && a && UUID_RE.test(a) && !b) {
    exigir(eu, ["direcao", "operacoes"]);
    await produtoDoMundo(eu, a); // antes de validar: robo nao renomeia nem exclui produto real
    const campos: Record<string, unknown> = {};
    for (const [k, max] of [["nome", 200], ["marca", 120], ["modelo", 120], ["descricao", 5000], ["categoria", 80], ["unidade", 20], ["observacao", 2000]] as const) if (k in corpo) campos[k] = txt(corpo[k], max);
    if ("situacao" in corpo) {
      if (!["ativo", "inativo", "revisar", "excluido"].includes(String(corpo.situacao))) throw new HttpError(400, "situação inválida");
      campos.situacao = corpo.situacao;
    }
    if ("nome" in campos && !campos.nome) throw new HttpError(400, "o nome não pode ficar vazio");
    if (!Object.keys(campos).length) throw new HttpError(400, "nada para alterar");
    await servico(`/rest/v1/produtos?id=eq.${a}`, { method: "PATCH", body: JSON.stringify({ ...campos, atualizado_em: new Date().toISOString() }) });
    return { ok: true };
  }
  throw new HttpError(404, "rota inexistente");
}
