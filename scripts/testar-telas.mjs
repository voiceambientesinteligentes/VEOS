// Testes de tela com dados simulados: monta dist/, copia tests/telas para dist/_teste, sobe o
// servidor local e abre cada pagina no Edge headless em 1366px e 390px (celular).
// Uso: node scripts/testar-telas.mjs [filtro]   (o ambiente bloqueia sessao de login de teste)
// Abre algumas telas ao mesmo tempo (metade dos nucleos, no maximo 4; TELAS_JUNTAS muda). Porta: PORTA (padrao 8878).
import { execFile, execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";

const EDGE = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", "/usr/bin/microsoft-edge", "/usr/bin/chromium", "/usr/bin/google-chrome"]
  .find((p) => existsSync(p));
if (!EDGE) throw new Error("navegador (Edge/Chromium) nao encontrado");
execFileSync(process.execPath, ["scripts/build-web.mjs"], { stdio: "inherit" });
cpSync("tests/telas", "dist/_teste", { recursive: true });
const PORTA = Number(process.env.PORTA) || 8878, BASE = `http://127.0.0.1:${PORTA}/_teste/`;
const servidor = spawn(process.execPath, ["scripts/serve-web.mjs"], { stdio: "ignore", env: { ...process.env, PORTA: String(PORTA) } });
await new Promise((r) => setTimeout(r, 800));

const filtro = process.argv[2] ?? "";
const paginas = readdirSync("tests/telas").filter((f) => f.endsWith(".html") && !f.startsWith("_") && f.includes(filtro));
const casos = paginas.flatMap((p) => {
  const hashes = (/<!--\s*casos:\s*([^>]*?)\s*-->/.exec(readFileSync(`tests/telas/${p}`, "utf8"))?.[1] ?? "").split(/\s+/).filter(Boolean);
  return (hashes.length ? hashes : [""]).flatMap((hs) => [[p, hs, 1366, 900], [p, hs, 390, 844]]);
});
let falhas = 0;
// no celular nao ha mouse: a tela abre como em aparelho de toque (os controles que o mouse dispensa aparecem)
const TOQUE = "--blink-settings=primaryHoverType=1,availableHoverTypes=1,primaryPointerType=2,availablePointerTypes=2";
/** Abre a tela no navegador headless e devolve o DOM final ("" se o navegador travar). */
function abrir(p, hs, w, hgt) {
  const perfil = mkdtempSync(join(tmpdir(), "veos-edge-")), alvo = `${p}${hs ? `#${hs}` : ""}`;
  const args = ["--headless=new", "--disable-gpu", "--no-first-run", ...(process.platform === "linux" ? ["--no-sandbox"] : []), ...(w < 500 ? [TOQUE] : []), `--user-data-dir=${perfil}`, `--window-size=${Math.max(w, 600)},${hgt + 100}`, "--virtual-time-budget=10000", "--dump-dom", w < 500 ? `${BASE}_moldura.html?w=${w}&h=${hgt}&src=${encodeURIComponent(alvo)}` : `${BASE}${alvo}`];
  return new Promise((ok) => execFile(EDGE, args, { encoding: "utf8", timeout: 60000, maxBuffer: 64 * 1024 * 1024 }, async (_e, dom) => {
    // o perfil do navegador serve uma vez so (uns 13 MB): sem apagar, as rodadas de teste encheram o disco do computador (26/12/2026)
    await rm(perfil, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 }).catch(() => {});
    ok(String(dom ?? ""));
  }));
}
async function testar([p, hs, w, hgt]) {
  const linhas = [];
  let dom = await abrir(p, hs, w, hgt);
  // navegador headless as vezes trava ao abrir (0 bytes, visto no CI): tenta UMA vez de novo.
  // So o travamento repete; falha da tela (erro JS, rolagem, texto ruim) nunca e repetida.
  if (!/data-pronto="1"/.test(dom) && dom.length < 200) {
    linhas.push(`aviso ${p}${hs ? `#${hs}` : ""} @${w}px: navegador não terminou (${dom.length} bytes); repetindo uma vez`);
    dom = await abrir(p, hs, w, hgt);
  }
  const attr = (n) => (new RegExp(`<body[^>]*\\sdata-${n}="([^"]*)"`).exec(dom) ?? [])[1];
  const prob = [];
  if (attr("pronto") !== "1") prob.push(`tela nao terminou (${dom.length} bytes)`);
  if (attr("erros")) prob.push(`erros JS: ${attr("erros")}`);
  if (attr("overflow") === "true") prob.push(`rolagem lateral${attr("largos") ? ` (${attr("largos")})` : ""}`);
  if (w < 500 && Number(attr("largura")) !== w) prob.push(`largura real ${attr("largura")}px`);
  if (attr("ruins")) prob.push(`texto ruim: ${attr("ruins")}`);
  if (attr("partidas")) prob.push(`palavra partida em botão ou etiqueta: ${attr("partidas")}`);
  if (attr("fora")) prob.push(`botão ou campo fora do quadro: ${attr("fora")}`);
  if (attr("cortados")) prob.push(`número cortado no campo: ${attr("cortados")}`);
  if (attr("frases")) prob.push(`frase cortada no campo: ${attr("frases")}`);
  if (attr("escolhas")) prob.push(`escolha cortada na caixa: ${attr("escolhas")}`);
  if (attr("dicas")) prob.push(`dica cortada no campo: ${attr("dicas")}`);
  if (attr("ouro")) prob.push(`mais de um botão de ouro à vista: ${attr("ouro")}`);
  if (attr("aba")) prob.push(`aba escolhida fora da vista: ${attr("aba")}`);
  if (attr("colunas")) prob.push(`tabela esconde coluna para o lado: ${attr("colunas")}`);
  if (attr("codigos")) prob.push(`código do sistema no texto: ${attr("codigos")}`);
  if (prob.length) falhas++;
  linhas.push(`${prob.length ? "FALHA" : "ok   "} ${p}${hs ? `#${hs}` : ""} @${w}px${prob.length ? ` -> ${prob.join("; ")}` : ""}`);
  // no GitHub Actions a falha vira anotacao (legivel pela API publica de check-runs, sem login)
  if (prob.length && process.env.GITHUB_ACTIONS) linhas.push(`::error title=Tela ${p} @${w}px::${prob.join("; ").replace(/[\r\n]+/g, " ").slice(0, 900)}`);
  console.log(linhas.join("\n"));
}
const fila = [...casos], juntas = Math.max(1, Number(process.env.TELAS_JUNTAS) || Math.min(4, Math.ceil(availableParallelism() / 2)));
await Promise.all(Array.from({ length: juntas }, async () => { while (fila.length) await testar(fila.shift()); }));
servidor.kill();
console.log(`${casos.length - falhas}/${casos.length} telas aprovadas`);
process.exit(falhas ? 1 : 0);
