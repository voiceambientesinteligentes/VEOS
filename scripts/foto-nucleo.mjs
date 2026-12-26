// Foto da esfera do nucleo para a abertura (apps/web/icons/nucleo.webp): o primeiro quadro em repouso, sem o contorno, a barra e o
// brilho dela, que a abertura desenha por cima (apps/web/index.html). Tire outra se a esfera mudar em js/ui/nucleo.js: e por serem
// iguais que o logo da abertura vira o nucleo vivo sem salto. Precisa do Playwright e de placa de video.
// Uso: node scripts/foto-nucleo.mjs
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const FORA = [/cor = mix\(cor, metal, anel\);/, /alfa = max\(alfa, anel\);/, /\n\s*cor \+= claro \* exp\(-perto[^\n]*/, /\n\s*cor = mix\(cor, mix\(claro[^\n]*barra\);/, /alfa = max\(alfa, barra\);/, / \+ g \* 0\.008/];
const TIPO = { js: "text/javascript", css: "text/css" };
const b = await chromium.launch({ channel: "msedge", args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 640, height: 640 }, reducedMotion: "reduce" });
p.on("pageerror", (e) => { throw e; });
await p.route("http://veos.local/**", (r) => {
  const arq = new URL(r.request().url()).pathname.slice(1);
  if (!arq) return r.fulfill({ contentType: "text/html", body: '<!doctype html><style>body { margin: 0; background: #0a0b0d } div { width: 640px; height: 640px } canvas { display: block; width: 100%; height: 100% }</style><div></div>' });
  const onde = [`apps/web/${arq}`, `apps/portal/web/${arq}`].find(existsSync);
  if (!onde) return r.fulfill({ status: 404 });
  let texto = readFileSync(onde, "utf8");
  if (arq.endsWith("/nucleo.js")) for (const x of FORA) { if (!x.test(texto)) throw new Error(`o desenho do nucleo mudou, ajuste FORA: ${x}`); texto = texto.replace(x, ""); }
  return r.fulfill({ contentType: TIPO[arq.split(".").at(-1)], body: texto });
});
await p.goto("http://veos.local/");
const ligou = await p.evaluate(async () => {
  const { montarNucleo, nucleoPronto } = await import("/js/ui/nucleo.js");
  if (!await nucleoPronto) return false;
  montarNucleo(document.querySelector("div"), null, { raio: 0.46, orbitas: false });
  return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(true))));
});
if (!ligou) throw new Error("sem placa de video: a foto sairia vazia");
// so a esfera (298 px no meio) e de volta em WebP pelo proprio navegador
const png = await p.screenshot({ clip: { x: 171, y: 171, width: 298, height: 298 } });
const webp = await p.evaluate(async (dados) => {
  const img = new Image(); img.src = `data:image/png;base64,${dados}`; await img.decode();
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; c.getContext("2d").drawImage(img, 0, 0);
  return c.toDataURL("image/webp", 0.84).split(",")[1];
}, png.toString("base64"));
writeFileSync("apps/web/icons/nucleo.webp", Buffer.from(webp, "base64"));
console.log(`apps/web/icons/nucleo.webp: ${Math.round(webp.length * 0.75)} bytes`);
await b.close();
