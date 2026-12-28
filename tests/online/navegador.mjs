// Teste de navegador contra o SITE PUBLICADO (GitHub Pages) e a API real: um usuario TESTE da
// direcao (senha aleatoria renovada a cada execucao, nunca impressa) entra com sessao injetada
// e percorre as telas principais no computador e no celular (390 px). Confere: tela abre sem
// erro, sem erro de JavaScript, sem texto "undefined"/"NaN" e sem rolagem lateral no celular.
// O usuario TESTE fica INATIVO no fim. So leitura: nenhuma tela e preenchida.
// Uso: node scripts/online.mjs tests/online/navegador.mjs   (VEOS_SITE para outro endereco)
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright";

const URL_BASE = process.env.SUPABASE_URL, ANON = process.env.SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_BASE || !ANON || !SERVICE) throw new Error("defina SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY");
const SITE = process.env.VEOS_SITE ?? "https://voiceambientesinteligentes.github.io/VEOS/";
// GitHub Actions usa usuarios TESTE proprios (nao colide com execucao local ao mesmo tempo)
const EMAIL = `teste-navegador${process.env.CI ? "-ci" : ""}@veos-teste.invalid`;
const admin = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
const TELAS = [
  "#/ia", "#/instalacoes", "#/hoje", "#/operar", "#/visao", "#/orbita", "#/radar", "#/diretores", "#/mensagens", "#/conselho", "#/integracoes", "#/biblioteca/governanca", "#/biblioteca/decisoes", "#/biblioteca/revisoes",
  "#/pedidos", "#/estoque", "#/recebimentos", "#/produtos", "#/produtos/revisao", "#/compras", "#/compras/nova", "#/contas-pagar", "#/zoho/books", "#/zoho/crm", "#/setor/financas", "#/setor/vendas", "#/setor/marketing/manual", "#/setor/direcao/manual",
  "#/negociacao", "#/propostas", "#/calculadora", "#/projetos", "#/sistema/saude", "#/sistema/usuarios", "#/sistema/exportar", "#/sistema/validacao", "#/conta",
  "#/painel-dono", "#/comercial", "#/plano", "#/cfo/diagnostico", "#/cfo/precos", "#/cfo/formulario", "#/cfo/estoque",
  "#/operar", "#/clientes", "#/fornecedores", "#/contratos", "#/orcamentos", "#/orcamentos?aba=zoho", "#/orcamentos/novo", "#/contato", "#/prospeccao", "#/conteudo", "#/estrutura/vendas",
];
const CELULAR = ["#/ia", "#/instalacoes", "#/hoje", "#/operar", "#/contato", "#/orcamentos/novo", "#/clientes", "#/conteudo", "#/painel-dono", "#/plano", "#/hoje", "#/operar", "#/visao", "#/orbita", "#/radar", "#/produtos", "#/pedidos", "#/compras", "#/contas-pagar", "#/recebimentos", "#/biblioteca/revisoes", "#/negociacao", "#/sistema/saude", "#/sistema/usuarios", "#/conta"];
const membro = (user_id, ativo) => fetch(`${URL_BASE}/rest/v1/membros`, { method: "POST", headers: { ...admin, Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id, nome: "Usuario TESTE navegador", papel: "direcao", ativo }) });

// usuario TESTE e sessao
const senha = randomBytes(24).toString("base64url");
const lista = await (await fetch(`${URL_BASE}/auth/v1/admin/users?per_page=1000`, { headers: admin })).json();
let user = lista.users.find((u) => u.email === EMAIL);
if (!user) user = await (await fetch(`${URL_BASE}/auth/v1/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email: EMAIL, password: senha, email_confirm: true }) })).json();
else assert.equal((await fetch(`${URL_BASE}/auth/v1/admin/users/${user.id}`, { method: "PUT", headers: admin, body: JSON.stringify({ password: senha, ban_duration: "none" }) })).status, 200);
assert.ok((await membro(user.id, true)).ok, "membro TESTE");
const tok = await (await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: EMAIL, password: senha }) })).json();
assert.ok(tok.access_token, "login TESTE");
const sessao = JSON.stringify({ access_token: tok.access_token, refresh_token: tok.refresh_token, expira_em: Date.now() + tok.expires_in * 1000, email: EMAIL });

const navegador = await chromium.launch(process.env.CI ? {} : { channel: "msedge" });
const falhas = [], oks = [];
const falhasTela = []; // { nome, viewport, t, texto } para repetir uma vez (propagacao do GitHub Pages)
/** Zoho desligado e um estado previsto: a consulta responde 409 e a tela avisa. Vale o endereco, porque a resposta pode chegar ja na tela seguinte. */
const previsto = (m) => /status of 409/.test(m.text()) && m.location().url.includes("/api/zoho/");
/** Abre a tela e espera a rede parar. Servidor ocupado: a tela conta como falha e entra na repeticao, em vez de derrubar o teste inteiro. */
const abrir = (pg, t) => pg.goto(`${SITE}${t}`, { waitUntil: "networkidle" }).then(() => null, (e) => (/Timeout/.test(e.message) ? "não terminou de carregar em 30 s" : e.message.split("\n")[0]));
async function percorrer(nome, viewport, telas, { extras = true } = {}) {
  const ctx = await navegador.newContext({ viewport, locale: "pt-BR" });
  await ctx.addInitScript((s) => localStorage.setItem("veos.sessao", s), sessao);
  const pg = await ctx.newPage();
  const errosJs = [];
  pg.on("pageerror", (e) => errosJs.push(e.message));
  pg.on("console", (m) => m.type() === "error" && !/Content Security Policy|favicon/.test(m.text()) && !previsto(m) && errosJs.push(m.text()));
  await abrir(pg, "#/orbita");
  for (const t of telas) {
    errosJs.length = 0;
    const demora = await abrir(pg, t);
    await pg.waitForFunction(() => document.querySelector("#view")?.children.length > 0, null, { timeout: 20000 }).catch(() => {});
    await pg.waitForTimeout(400);
    const r = await pg.evaluate(() => ({
      texto: document.getElementById("view")?.innerText ?? "",
      titulo: document.getElementById("view-title")?.textContent ?? "",
      lateral: document.documentElement.scrollWidth > window.innerWidth + 1,
    }));
    const prob = demora ? [demora] : [];
    if (r.titulo === "Entrar" || /Não foi possível abrir esta tela|Enviar link de acesso/.test(r.titulo + r.texto.slice(0, 200))) prob.push(`não abriu (${r.titulo}: ${r.texto.slice(0, 120).replace(/\s+/g, " ")})`);
    if (/\b(undefined|NaN)\b/.test(r.texto)) prob.push("texto undefined/NaN");
    if (t !== "#/ia" && r.titulo === "IA VEOS") prob.push("rota caiu na tela inicial (tela não publicada?)");
    if (r.lateral) prob.push("rolagem lateral");
    if (errosJs.length) prob.push(`erro JS: ${errosJs.join(" | ").slice(0, 300)}`);
    const linha = `${nome} ${t}${prob.length ? ` -> ${prob.join("; ")}` : ""}`;
    (prob.length ? falhas : oks).push(linha);
    if (prob.length) falhasTela.push({ nome, viewport, t, texto: linha });
  }
  if (nome === "computador" && extras) {
    // PWA e busca global no site publicado
    // o manifesto e lido pelo Playwright (a CSP do site so deixa a pagina chamar a API)
    const url = await pg.evaluate(() => document.querySelector('link[rel="manifest"]')?.href ?? null);
    const m = url ? await ctx.request.get(url).then((r) => r.json()).catch(() => null) : null;
    const sw = await pg.evaluate(async () => Boolean(await navigator.serviceWorker?.getRegistration().catch(() => null)));
    const pwa = { manifesto: m?.short_name ?? null, sw };
    (pwa.manifesto === "VEOS" && pwa.sw ? oks : falhas).push(`PWA: manifesto ${pwa.manifesto ?? "ausente"}, service worker ${pwa.sw ? "registrado" : "ausente"}`);
    const falhasImg = [];
    pg.on("response", (r) => { if (r.url().includes("/storage/v1/") && r.status() >= 400) falhasImg.push(`${r.status()} ${r.url().split("?")[0].split("/").pop()}`); });
    pg.on("console", (m) => { if (/Content Security Policy/.test(m.text()) && /img/.test(m.text())) falhasImg.push("CSP bloqueou imagem"); });
    // servidor frio ou ocupado: tenta de novo uma vez; se falhar, o motivo leva o que a tela mostrava
    let fotos = { total: 0, ok: 0 };
    for (let vez = 0; vez < 2 && !(fotos.total && fotos.ok === fotos.total); vez++) {
      falhasImg.length = 0;
      if (vez) await pg.reload({ waitUntil: "networkidle" }).catch(() => {});
      await pg.goto(`${SITE}#/produtos`, { waitUntil: "networkidle" }).catch(() => {}); // foto demorada: quem decide e a contagem abaixo
      await pg.waitForFunction(() => [...document.querySelectorAll("img.produto-foto")].filter((x) => x.getBoundingClientRect().top < innerHeight).reduce((ok, x, _, l) => ok && l.length > 0 && x.complete, true) && document.querySelectorAll("img.produto-foto").length > 0, null, { timeout: 20000 }).catch(() => {});
      fotos = await pg.evaluate(() => { const i = [...document.querySelectorAll("img.produto-foto")].filter((x) => x.getBoundingClientRect().top < innerHeight); return { total: i.length, ok: i.filter((x) => x.complete && x.naturalWidth > 0).length }; });
    }
    if (falhasImg.length) falhas.push(`fotos: ${[...new Set(falhasImg)].slice(0, 3).join(" | ")}`);
    const naTela = fotos.total ? "" : ` (na tela: ${(await pg.evaluate(() => document.querySelector("#view")?.innerText ?? "")).replace(/\s+/g, " ").slice(0, 160)})`;
    (fotos.total && fotos.ok === fotos.total ? oks : falhas).push(`catalogo: ${fotos.ok}/${fotos.total} fotos carregadas${naTela}`);
    await pg.keyboard.press("Control+k");
    await pg.waitForTimeout(300);
    await pg.keyboard.type("saude");
    await pg.waitForTimeout(500);
    const achou = await pg.evaluate(() => document.querySelector(".busca-dialogo")?.textContent.includes("Saúde do sistema") ?? false);
    (achou ? oks : falhas).push("busca global (Ctrl+K) encontra telas");
  }
  await ctx.close();
}
try {
  await percorrer("computador", { width: 1366, height: 900 }, TELAS);
  await percorrer("celular", { width: 390, height: 844 }, CELULAR);
  // O teste roda logo apos a publicacao: o GitHub Pages pode servir arquivos antigos e novos
  // misturados por alguns minutos. Tela que falhou e repetida UMA vez depois de 90 s; so a falha
  // que persiste conta (a passageira vira aviso).
  if (falhasTela.length) {
    const repetir = falhasTela.splice(0);
    for (const f of repetir) falhas.splice(falhas.indexOf(f.texto), 1);
    console.log(`${repetir.length} tela(s) falharam; repetindo em 90 s (propagação do site): ${repetir.map((f) => f.texto).join(" || ")}`);
    await new Promise((r) => setTimeout(r, 90000));
    for (const nome of [...new Set(repetir.map((f) => f.nome))]) {
      const daVez = repetir.filter((f) => f.nome === nome);
      await percorrer(nome, daVez[0].viewport, daVez.map((f) => f.t), { extras: false });
    }
    for (const f of repetir) if (!falhasTela.some((x) => x.nome === f.nome && x.t === f.t)) {
      console.log(`aviso: passou na 2a tentativa: ${f.texto}`);
      if (process.env.GITHUB_ACTIONS) console.log(`::warning title=Navegador (passageiro)::${f.texto.replace(/[\r\n]+/g, " ").slice(0, 900)}`);
    }
  }
} finally {
  await navegador.close();
  await membro(user.id, false); // TESTE fica inativo
}
for (const o of oks) console.log(`ok    ${o}`);
for (const f of falhas) {
  console.log(`FALHA ${f}`);
  // no GitHub Actions a falha vira anotacao (legivel pela API publica de check-runs, sem login)
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=Navegador::${String(f).replace(/[\r\n]+/g, " ").slice(0, 900)}`);
}
console.log(`\n${oks.length}/${oks.length + falhas.length} telas OK no site publicado (${SITE})`);
process.exit(falhas.length ? 1 : 0);
