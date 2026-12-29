// A PRANCHA: o apartamento-tipo da VOICE (inventado) em linha fina, com os eletrodutos em azul. Um desenho só, em SVG, para a página
// pública e, quadro a quadro, para o GIF dos e-mails (que não aceitam SVG).
// Uso: node scripts/ambiente/prancha.mjs svg                 escreve o SVG na saída (vai dentro de apps/web/planta/index.html)
//      node scripts/ambiente/prancha.mjs quadros <pasta>     fotografa os quadros; depois: python scripts/ambiente/montar.py pranchas <pasta> <destino>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const S = 43, OX = 15, OY = 12, AZUL = "#1779a3", r1 = (v) => Math.round(v * 10) / 10, X = (x) => r1(OX + x * S), Y = (z) => r1(OY + z * S), D = (v) => r1(v * S);
const ret = (x0, z0, x1, z1, r = 0) => `<rect x="${X(x0)}" y="${Y(z0)}" width="${D(x1 - x0)}" height="${D(z1 - z0)}"${r ? ` rx="${r}"` : ""}/>`;
const cir = (x, z, r) => `<circle cx="${X(x)}" cy="${Y(z)}" r="${D(r)}"/>`, eli = (x, z, a, b) => `<ellipse cx="${X(x)}" cy="${Y(z)}" rx="${D(a)}" ry="${D(b)}"/>`;
const lin = (...p) => `<path d="M${p.map(([a, b]) => `${X(a)} ${Y(b)}`).join(" L")}"/>`, cada = (l, f) => l.map(f).join("");
const cama = (x, l) => ret(x - l / 2, 0.12, x + l / 2, 2.15, 3) + lin([x - l / 2, 0.95], [x + l / 2, 0.95]) + ret(x - l * 0.44, 0.22, x - l * 0.06, 0.62, 4) + ret(x + l * 0.06, 0.22, x + l * 0.44, 0.62, 4) + ret(x - l / 2 - 0.5, 0.1, x - l / 2 - 0.08, 0.48) + ret(x + l / 2 + 0.08, 0.1, x + l / 2 + 0.5, 0.48);
const MOVEIS = [
  cama(2.3, 1.85), cama(8.3, 1.6), ret(1.5, 2.36, 3.1, 2.72, 2),
  ret(4.75, 0.05, 6.6, 0.55), eli(5.25, 0.3, 0.22, 0.15), eli(6.1, 0.3, 0.22, 0.15), ret(5.66, 1.15, 6.58, 2.88, 18), eli(6.12, 2, 0.36, 0.74), ret(4.72, 1.55, 4.92, 1.95), eli(5.12, 1.75, 0.24, 0.17),
  ret(9.82, 0.05, 10.3, 3), cada([0.8, 1.54, 2.28], (z) => lin([9.82, z], [10.3, z])),
  ret(10.62, 0.04, 13.82, 0.36), ret(11.2, 1.35, 13.3, 2.1), ret(11.75, 1.44, 12.75, 1.52), ret(11.97, 2.2, 12.53, 2.74, 7),
  ret(0.75, 4.95, 4.35, 8.1), ret(0.05, 5.3, 0.48, 7.9), ret(3, 5.1, 4.12, 7.95, 4), lin([3.85, 5.1], [3.85, 7.95]), lin([3, 6.05], [3.85, 6.05]), lin([3, 7], [3.85, 7]), ret(2.05, 5.1, 3, 6.05, 4), cir(1.85, 6.95, 0.48), cir(1.35, 7.4, 0.28),
  ret(5.45, 5.75, 7.95, 6.85, 2), cada([5.85, 6.7, 7.55], (x) => cada([5.42, 7.18], (z) => ret(x - 0.22, z - 0.22, x + 0.22, z + 0.22, 4))),
  ret(11.3, 4.36, 13.95, 4.98), cada([11.95, 12.6, 13.25], (x) => lin([x, 4.36], [x, 4.98])), ret(13.36, 4.98, 13.98, 9.82), ret(13.48, 6.2, 13.86, 6.85, 4), ret(13.48, 7.9, 13.86, 8.5, 2), ret(10.5, 5.9, 11.76, 9.1), cada([6.45, 7.2, 7.95, 8.7], (z) => cir(10.18, z, 0.19)),
  cada([1.6, 3.3], (x) => ret(x - 0.36, 8.72, x + 0.36, 9.72, 3)), cir(2.45, 9.2, 0.22), ret(5, 8.62, 7.9, 9.05, 4), cada([0.35, 4.6, 8.35], (x) => cir(x, 9.62, 0.2)),
].join("");
const porta = (x, z) => { const r = D(0.9); return `<path d="M${X(x)} ${Y(z)} V${r1(Y(z) - r)} A${r} ${r} 0 0 1 ${r1(X(x) + r)} ${Y(z)}"/>`; }, rb = D(0.85);
const VAOS = cada([3.55, 7.05, 10.75], (x) => porta(x, 4.27)) + `<path d="M${X(4.6)} ${Y(2.75)} H${r1(X(4.6) + rb)} A${rb} ${rb} 0 0 1 ${X(4.6)} ${r1(Y(2.75) + rb)}"/>`
  + cada([[-0.16, 1, 0, 3], [14, 1.2, 14.16, 3], [-0.16, 8.5, 0, 10]], ([a, b, c, d]) => ret(a, b, c, d) + lin([(a + c) / 2, b], [(a + c) / 2, d])) + ret(0.45, 8.36, 8.3, 8.44) + lin([4.37, 8.36], [4.37, 8.44]) + ret(-0.16, 10, 8.8, 10.1) + ret(8.8, 10, 14.16, 10.14);
const PAREDES = cada([[-0.16, -0.16, 14.16, 0], [-0.16, 0, 0, 1], [-0.16, 3, 0, 8.5], [14, 0, 14.16, 1.2], [14, 3, 14.16, 10.14], [0, 4.2, 3.55, 4.34], [4.45, 4.2, 7.05, 4.34], [7.95, 4.2, 10.75, 4.34], [11.65, 4.2, 14, 4.34], [4.53, 0, 4.67, 2.75], [4.53, 3.6, 4.67, 4.2], [6.73, 0, 6.87, 4.2], [10.33, 0, 10.47, 4.2], [0, 8.33, 0.45, 8.47], [8.3, 8.33, 8.8, 8.47], [8.73, 8.4, 8.87, 10]], (p) => ret(...p));
const DO_RACK = [9.38, 4.7];
const ROTAS = [[[9.38, 5.16], [3.32, 5.16], [3.32, 4.2]], [[9.38, 5.16], [6.9, 5.16], [6.9, 4.2]], [[9.38, 5.16], [10.62, 5.16], [10.62, 4.2]], [[9.38, 5.24], [0.26, 5.24], [0.26, 6.6]], [[9.38, 5.32], [4.76, 5.32], [4.76, 8.2], [0.7, 8.2]], [[9.38, 5.32], [11.13, 5.32], [11.13, 8.5]], [[9.38, 5.4], [8.58, 5.4], [8.58, 8.2]]].map((r) => [DO_RACK, ...r]);
/** Caminho com cantos arredondados. */
function caminho(rota, r = 7) {
  const q = rota.map(([a, b]) => [X(a), Y(b)]), para = (m, n) => { const d = Math.abs(n[0] - m[0]) + Math.abs(n[1] - m[1]) || 1; return [(n[0] - m[0]) / d, (n[1] - m[1]) / d]; };
  let d = `M${q[0].join(" ")}`;
  for (let i = 1; i < q.length - 1; i++) { const e = para(q[i - 1], q[i]), s = para(q[i], q[i + 1]), b = q[i]; d += ` L${r1(b[0] - e[0] * r)} ${r1(b[1] - e[1] * r)} Q${b.join(" ")} ${r1(b[0] + s[0] * r)} ${r1(b[1] + s[1] * r)}`; }
  return `${d} L${q.at(-1).join(" ")}`;
}
const MARCAS = { dutos: [[5.75, 5.24], [6.9, 3.6, 4.2], [9.38, 3.6, 4.4]], cenas: [[1.85, 6.05], [6.7, 6.3], [2.3, 1.55]], limpa: [] };
const COMODOS = [[0, 4.34, 4.95, 8.33], [4.95, 4.34, 8.8, 8.33], [0, 0, 4.53, 4.2]]; // sala, jantar e suíte
export const VISTA = "0 0 640 461";
/** tipo: dutos | cenas | limpa. ate: quanto dos eletrodutos ja saiu do rack (0 a 1). acesos: quantos comodos estao com a luz ligada. */
export function prancha(tipo, { ate = 1, acesos = 3, atributos = "" } = {}) {
  const cena = tipo === "cenas", marca = ([x, z, desce], i) => `${desce ? `<path d="M${X(x)} ${Y(z)} V${Y(desce)}" stroke="${AZUL}" stroke-width="1.4"/>` : ""}<circle cx="${X(x)}" cy="${Y(z)}" r="15" fill="${AZUL}" stroke="#fff" stroke-width="2.4"/><text x="${X(x)}" y="${r1(Y(z) + 5.6)}" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="700" fill="#fff">${i + 1}</text>`;
  return `<svg viewBox="${VISTA}"${atributos}>${cena ? `<g fill="#fbe8c4">${cada(COMODOS.slice(0, acesos), (c) => ret(...c))}</g>` : ""}<g fill="none" stroke="#8f9394" stroke-width="1">${MOVEIS}</g><g fill="none" stroke="#5b5f61" stroke-width="1">${VAOS}</g><g fill="#23282b">${PAREDES}</g><g fill="none" stroke="${AZUL}" stroke-width="2" stroke-linecap="round">${cada(ROTAS, (r) => `<path class="fio" pathLength="1" d="${caminho(r)}"${ate < 1 ? ` stroke-dasharray="1 1" stroke-dashoffset="${r1((1 - ate) * 1000) / 1000}"` : ""}/>`)}</g>${ate < 1 ? "" : `<g fill="#fff" stroke="${AZUL}" stroke-width="2">${cada(ROTAS, (r) => `<circle cx="${X(r.at(-1)[0])}" cy="${Y(r.at(-1)[1])}" r="4.6"/>`)}</g>`}<rect x="${X(9)}" y="${Y(4.38)}" width="${D(0.76)}" height="${D(0.48)}" fill="${AZUL}"/>${MARCAS[tipo].map((m, i) => (cena && i >= acesos ? "" : marca(m, i))).join("")}</svg>`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [modo, pasta] = process.argv.slice(2);
  if (modo === "svg") console.log(prancha("limpa"));
  else {
    const { chromium } = await import("playwright"); mkdirSync(pasta, { recursive: true });
    const b = await chromium.launch({ channel: "msedge" }), p = await b.newPage({ viewport: { width: 1172, height: 844 } }), PASSOS = 13, lista = [];
    const foto = async (nome, svg, ms) => { await p.setContent(`<body style="margin:0;background:#fff"><style>svg{display:block;width:1172px;height:844px}</style>${svg}`); await p.screenshot({ path: join(pasta, `${nome}.png`) }); return { nome, ms }; };
    // o 1o quadro e o desenho pronto: e o que aparece onde o GIF nao anda
    for (const t of ["dutos", "limpa"]) { const q = [await foto(`${t}-0`, prancha(t), 3400)]; for (let i = 0; i < PASSOS; i++) { const x = i / PASSOS; q.push(await foto(`${t}-${i + 1}`, prancha(t, { ate: 1 - (1 - x) ** 1.8 }), i ? 90 : 500)); } lista.push([`prancha-${t}`, q]); }
    lista.push(["prancha-cenas", [await foto("cenas-0", prancha("cenas"), 3000), await foto("cenas-1", prancha("cenas", { acesos: 0 }), 900), await foto("cenas-2", prancha("cenas", { acesos: 1 }), 1000), await foto("cenas-3", prancha("cenas", { acesos: 2 }), 1000)]]);
    writeFileSync(join(pasta, "quadros.json"), JSON.stringify(Object.fromEntries(lista))); await b.close(); console.log("ok", lista.map(([n, q]) => `${n}: ${q.length}`).join(", "));
  }
}
