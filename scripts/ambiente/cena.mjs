// AMBIENTES DA VOICE em escala real, para as fotos dos e-mails, da proposta e da página "a casa responde". São inventados: não são a casa de
// nenhum cliente. Metros: x para a direita, y para cima, z para quem olha; a parede do fundo fica em z = 0. Só dados: quem calcula a luz é
// tracar.mjs. Mesma casca (reboco, painel de nogueira, janela à esquerda) para sala, jantar e suíte.
const AMBIENTE = process.env.AMBIENTE ?? "sala";
export const GRUPOS = ["sol", "ceu", "sanca", "abajur", "banco"];
export const objetos = [], luzes = [];
const T = { caixa: 0, bola: 1, tubo: 2, haste: 3, macio: 4 };
// tex: 0 liso 1 assoalho 2 reboco 3 nogueira 4 tecido 5 travertino 6 linho translucido 7 ceramica 8 metal 9 teto
const add = (tipo, min, max, cor, tex = 0, o = {}) => objetos.push({ tipo: T[tipo], min, max, cor, tex, spec: o.spec ?? 0, rug: o.rug ?? 0.3, brilho: o.brilho ?? [0, 0, 0], grupo: o.grupo ? GRUPOS.indexOf(o.grupo) : -1, a: o.a ?? [0, 0, 0], b: o.b ?? [0, 0, 0], r: o.r ?? 0 });
const caixa = (x0, y0, z0, x1, y1, z1, cor, tex, o) => add("caixa", [x0, y0, z0], [x1, y1, z1], cor, tex, o);
const macio = (x0, y0, z0, x1, y1, z1, r, cor, tex, o = {}) => add("macio", [x0, y0, z0], [x1, y1, z1], cor, tex, { ...o, r });
const bola = (x, y, z, rx, ry, rz, cor, tex, o) => add("bola", [x - rx, y - ry, z - rz], [x + rx, y + ry, z + rz], cor, tex, o);
const tubo = (x, z, r, y0, y1, cor, tex, o) => add("tubo", [x - r, y0, z - r], [x + r, y1, z + r], cor, tex, o);
const haste = (a, b, r, cor, tex, o = {}) => add("haste", a.map((v, i) => Math.min(v, b[i]) - r), a.map((v, i) => Math.max(v, b[i]) + r), cor, tex, { ...o, a, b, r });
const luz = (grupo, c, u, v, cor) => luzes.push({ grupo: GRUPOS.indexOf(grupo), c, u, v, cor });
const quente = (k) => [1.0 * k, 0.66 * k, 0.36 * k];
let sem = 7; const rnd = () => { sem = (sem * 16807) % 2147483647; return sem / 2147483647; };

const C = { reboco: [0.71, 0.66, 0.59], teto: [0.84, 0.82, 0.79], piso: [0.5, 0.385, 0.27], nog: [0.235, 0.135, 0.078], boucle: [0.73, 0.69, 0.62], linho: [0.86, 0.82, 0.75], trav: [0.66, 0.59, 0.5], grafite: [0.05, 0.048, 0.046], champ: [0.43, 0.315, 0.205], tapete: [0.6, 0.55, 0.47], bronze: [0.078, 0.062, 0.05], barro: [0.33, 0.2, 0.13], argila: [0.6, 0.53, 0.44], oliva: [0.12, 0.15, 0.075], tronco: [0.2, 0.15, 0.1] };
const L = 6.2, F = 7.4, A = 2.85;
// casca
caixa(-0.3, -0.1, -0.2, L + 0.3, 0, F, C.piso, 1, { spec: 1, rug: 0.16 });
caixa(-0.3, A, 0.16, L + 0.3, A + 0.2, F, C.teto, 9);
caixa(-0.3, A + 0.16, -0.2, L + 0.3, A + 0.36, 0.16, C.teto, 9); // rasgo de luz no encontro com a parede
caixa(-0.3, 0, -0.2, 3.72, A + 0.2, 0, C.reboco, 2);
caixa(L, 0, -0.2, L + 0.2, A + 0.2, F, C.reboco, 2);
caixa(-0.3, 0, F, L + 0.3, A + 0.2, F + 0.2, C.reboco, 2);
// painel de nogueira, com porta escondida
for (let i = 0; i < 3; i++) { const x = 3.72 + i * 0.83; caixa(x + 0.004, 0.012, -0.2, x + 0.826, A + 0.2, 0.024, C.nog, 3, { spec: 1, rug: 0.35 }); }
caixa(3.72, 0, -0.2, L, A + 0.2, 0.004, [0.02, 0.014, 0.01], 0);
// parede da janela: peitoril nenhum, vao de piso a teto z 0.75..4.6
caixa(-0.3, 0, -0.2, 0, A + 0.2, 0.75, C.reboco, 2);
caixa(-0.3, 0, 4.7, 0, A + 0.2, F, C.reboco, 2);
caixa(-0.3, 2.62, 0.75, 0, A + 0.2, 4.7, C.reboco, 2);
for (const z of [0.75, 2.05, 3.36, 4.66]) caixa(-0.17, 0, z, -0.11, 2.62, z + 0.045, C.grafite, 8, { spec: 1, rug: 0.2 });
caixa(-0.17, 2.57, 0.75, -0.11, 2.62, 4.7, C.grafite, 8); caixa(-0.17, 0, 0.75, -0.11, 0.05, 4.7, C.grafite, 8);
// cortina de linho em pregas (duas folhas)
const prega = (z0, z1) => { let k = 0; for (let z = z0; z < z1; z += 0.062, k++) tubo(0.13 + (k % 2) * 0.055 + rnd() * 0.012, z, 0.043, 0.015, 2.78, C.linho, 6); };
prega(0.1, 1.2); prega(4.3, 5.2);
/** Cúpula de tecido acesa: emite para cima, para baixo e pelos quatro lados. */
function abajur(x, z, r, y0, y1) {
  tubo(x, z, r, y0, y1, [0.85, 0.8, 0.7], 6, { grupo: "abajur", brilho: quente(3.2) }); const k = r / 0.155, m = (y0 + y1) / 2, h = (y1 - y0) / 2;
  luz("abajur", [x, y0 + 0.005, z], [0.11 * k, 0, 0], [0, 0, 0.11 * k], quente(38)); luz("abajur", [x, y1 - 0.005, z], [0.11 * k, 0, 0], [0, 0, -0.11 * k], quente(38));
  for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) luz("abajur", [x + a * (r + 0.002), m, z + b * (r + 0.002)], [b * 0.12 * k, 0, -a * 0.12 * k], [0, h * 0.96, 0], quente(5.5));
}
/** Globo de vidro leitoso: seis faces em volta da esfera. */
function globo(x, y, z, r, k) { const m = r * 0.72; for (const [c, u, v] of [[[0, -r, 0], [m, 0, 0], [0, 0, m]], [[0, r, 0], [m, 0, 0], [0, 0, -m]], [[0, 0, r], [m, 0, 0], [0, m, 0]], [[0, 0, -r], [-m, 0, 0], [0, m, 0]], [[r, 0, 0], [0, 0, -m], [0, m, 0]], [[-r, 0, 0], [0, 0, m], [0, m, 0]]]) luz("abajur", [x + c[0], y + c[1], z + c[2]], u, v, quente(k)); }
const MOVEIS = {
 sala() {
  // sofa baixo e comprido
  caixa(0.92, 0.0, 0.34, 3.12, 0.07, 1.12, C.grafite, 0);
  macio(0.8, 0.07, 0.22, 3.26, 0.3, 1.22, 0.07, C.boucle, 4);
  macio(0.8, 0.12, 0.14, 3.26, 0.7, 0.42, 0.1, C.boucle, 4);
  macio(0.98, 0.28, 0.36, 2.02, 0.45, 1.24, 0.07, C.boucle, 4); macio(2.03, 0.28, 0.36, 3.08, 0.45, 1.24, 0.07, C.boucle, 4);
  macio(0.7, 0.07, 0.18, 0.98, 0.56, 1.24, 0.1, C.boucle, 4); macio(3.08, 0.07, 0.18, 3.36, 0.56, 1.24, 0.1, C.boucle, 4);
  macio(1.02, 0.44, 0.4, 1.5, 0.84, 0.58, 0.085, [0.47, 0.39, 0.3], 4); macio(1.42, 0.44, 0.5, 1.84, 0.76, 0.66, 0.075, C.linho, 4);
  macio(2.55, 0.44, 0.42, 3.03, 0.84, 0.6, 0.085, C.linho, 4);
  macio(2.2, 0.452, 0.62, 2.62, 0.475, 1.265, 0.011, [0.4, 0.27, 0.17], 4); macio(2.2, 0.16, 1.243, 2.62, 0.47, 1.268, 0.011, [0.4, 0.27, 0.17], 4);
  // tapete
  macio(0.45, 0, 0.75, 4.35, 0.022, 3.7, 0.01, C.tapete, 4);
  // mesas de travertino
  tubo(2.0, 2.18, 0.5, 0.02, 0.31, C.trav, 5, { spec: 1, rug: 0.4 }); tubo(2.78, 2.55, 0.3, 0.02, 0.42, C.nog, 3, { spec: 1, rug: 0.35 });
  macio(1.72, 0.31, 2.1, 2.08, 0.338, 2.36, 0.006, [0.72, 0.68, 0.6], 0); macio(1.75, 0.338, 2.12, 2.05, 0.362, 2.34, 0.006, [0.2, 0.18, 0.16], 0);
  bola(2.25, 0.335, 2.05, 0.12, 0.05, 0.12, C.argila, 7);
  bola(2.8, 0.52, 2.52, 0.085, 0.1, 0.085, C.barro, 7); tubo(2.8, 2.52, 0.03, 0.58, 0.68, C.barro, 7); tubo(2.8, 2.52, 0.036, 0.675, 0.685, C.barro, 7);
  for (const [a, b, h] of [[0.1, 0.02, 0.52], [-0.07, 0.05, 0.44], [0.02, -0.06, 0.6]]) { let p = [2.8, 0.66, 2.52]; for (let i = 1; i <= 6; i++) { const t = i / 6, q = [2.8 + a * t * t * 1.7, 0.66 + h * t, 2.52 + b * t * t]; haste(p, q, 0.0022, [0.42, 0.33, 0.22], 0); if (i > 2) for (let k = 0; k < 5; k++) { const e = [rnd() - 0.5, rnd() * 0.8, rnd() - 0.5], m = Math.hypot(...e); haste(q, q.map((v, j) => v + e[j] / m * 0.035), 0.0036, [0.62, 0.5, 0.34], 0); } p = q; } }
  // luminaria de piso
  tubo(0.5, 0.52, 0.13, 0, 0.018, C.champ, 8, { spec: 1, rug: 0.2 }); haste([0.5, 0.01, 0.52], [0.5, 1.36, 0.52], 0.008, C.champ, 8, { spec: 1, rug: 0.2 });
  abajur(0.5, 0.52, 0.155, 1.32, 1.58);
 },
 jantar() {
  // aparador de nogueira com um quadro liso em cima
  macio(0.95, 0.2, 0.03, 3.15, 0.74, 0.46, 0.006, C.nog, 3, { spec: 1, rug: 0.35 }); for (const x of [1.68, 2.42]) caixa(x, 0.21, 0.455, x + 0.006, 0.73, 0.463, [0.02, 0.014, 0.01], 0);
  caixa(1.32, 1.1, 0.0, 2.78, 2.02, 0.035, C.nog, 3); caixa(1.335, 1.115, 0.02, 2.765, 2.005, 0.04, [0.62, 0.55, 0.46], 4); bola(2.28, 1.5, 0.036, 0.27, 0.27, 0.007, [0.36, 0.2, 0.12], 4);
  bola(1.25, 0.86, 0.24, 0.1, 0.13, 0.1, C.argila, 7); tubo(1.25, 0.24, 0.035, 0.95, 1.04, C.argila, 7); macio(2.6, 0.74, 0.12, 2.94, 0.765, 0.36, 0.005, [0.68, 0.63, 0.55], 0); macio(2.63, 0.765, 0.13, 2.92, 0.79, 0.35, 0.005, [0.3, 0.24, 0.2], 0);
  // mesa de pedra com dois pés redondos
  macio(1.2, 0.71, 1.72, 4.0, 0.755, 2.78, 0.02, C.trav, 5, { spec: 1, rug: 0.35 }); for (const x of [1.95, 3.25]) tubo(x, 2.25, 0.25, 0.02, 0.71, C.trav, 5);
  const cadeira = (x, z, s) => { macio(x - 0.26, 0.38, z - 0.25, x + 0.26, 0.49, z + 0.25, 0.045, C.boucle, 4); macio(x - 0.27, 0.42, z + s * 0.23 - 0.05, x + 0.27, 0.82, z + s * 0.23 + 0.05, 0.048, C.boucle, 4); for (const a of [-0.2, 0.2]) for (const b of [-0.18, 0.18]) haste([x + a, 0.4, z + b], [x + a * 1.12, 0.02, z + b * 1.12], 0.013, C.nog, 0); };
  for (const x of [1.72, 2.6, 3.48]) { cadeira(x, 1.5, -1); cadeira(x, 3.02, 1); }
  bola(2.6, 0.785, 2.22, 0.2, 0.045, 0.2, C.barro, 7); for (const [a, b] of [[-0.06, 0.02], [0.07, -0.03], [0.01, 0.08]]) bola(2.6 + a, 0.845, 2.22 + b, 0.045, 0.042, 0.045, [0.5, 0.42, 0.2], 0);
  macio(0.6, 0, 0.95, 4.6, 0.02, 3.6, 0.009, C.tapete, 4);
  // três globos sobre a mesa
  for (const [x, y] of [[1.85, 1.72], [2.6, 1.6], [3.35, 1.72]]) { haste([x, y, 2.25], [x, A, 2.25], 0.003, C.grafite, 0); tubo(x, 2.25, 0.03, y + 0.1, y + 0.17, C.champ, 8, { spec: 1, rug: 0.2 }); bola(x, y, 2.25, 0.115, 0.115, 0.115, [0.85, 0.8, 0.7], 0, { grupo: "abajur", brilho: quente(3.4) }); globo(x, y, 2.25, 0.118, 9); }
 },
 suite() {
  // cabeceira de nogueira de ponta a ponta, com a luz escondida atrás
  macio(0.62, 0.0, 0.05, 3.52, 1.12, 0.11, 0.006, C.nog, 3, { spec: 1, rug: 0.35 }); for (const x of [1.12, 3.14]) caixa(x, 0.0, 0.108, x + 0.005, 1.118, 0.1125, [0.02, 0.014, 0.01], 0);
  luz("banco", [2.07, 1.126, 0.028], [1.42, 0, 0], [0, 0, -0.012], quente(66));
  // cama: base, colchão, lençol, manta e travesseiros
  macio(1.22, 0.06, 0.12, 3.04, 0.26, 2.3, 0.03, C.boucle, 4); macio(1.24, 0.24, 0.13, 3.02, 0.47, 2.27, 0.06, [0.82, 0.79, 0.74], 4); macio(1.16, 0.2, 0.95, 3.1, 0.525, 2.33, 0.06, C.linho, 4); macio(1.17, 0.4, 0.78, 3.09, 0.55, 1.08, 0.055, [0.84, 0.81, 0.76], 4);
  macio(1.14, 0.18, 1.72, 3.12, 0.542, 2.2, 0.05, [0.45, 0.32, 0.22], 4);
  for (const x of [1.3, 2.18]) { macio(x, 0.46, 0.16, x + 0.78, 0.9, 0.34, 0.085, [0.84, 0.81, 0.76], 4); macio(x + 0.05, 0.46, 0.34, x + 0.73, 0.82, 0.5, 0.078, [0.62, 0.54, 0.44], 4); } macio(1.86, 0.47, 0.48, 2.4, 0.72, 0.62, 0.066, C.boucle, 4);
  // criados suspensos com abajures baixos
  for (const x of [0.9, 3.29]) { macio(x - 0.2, 0.36, 0.11, x + 0.2, 0.5, 0.5, 0.006, C.trav, 5, { spec: 1, rug: 0.4 }); bola(x, 0.58, 0.28, 0.07, 0.08, 0.07, C.argila, 7); tubo(x, 0.28, 0.008, 0.64, 0.7, C.champ, 8, { spec: 1, rug: 0.2 }); abajur(x, 0.28, 0.12, 0.69, 0.87); }
  // banco no pé da cama e tapete
  macio(1.45, 0.3, 2.52, 2.82, 0.45, 2.98, 0.06, C.boucle, 4); for (const x of [1.6, 2.67]) tubo(x, 2.75, 0.07, 0.02, 0.32, C.nog, 3); macio(0.5, 0, 1.0, 3.95, 0.02, 3.45, 0.009, C.tapete, 4);
 },
};
MOVEIS[AMBIENTE]();
// banco de pedra junto ao painel, com livros
macio(4.62, 0.3, 0.05, 6.12, 0.38, 0.46, 0.006, C.trav, 5, { spec: 1, rug: 0.4 });
macio(4.8, 0.38, 0.14, 5.1, 0.41, 0.36, 0.005, [0.68, 0.63, 0.55], 0); macio(4.82, 0.41, 0.15, 5.08, 0.435, 0.35, 0.005, [0.42, 0.3, 0.2], 0);
// oliveira em vaso de barro
const vx = 5.42, vz = 1.15;
bola(vx, 0.24, vz, 0.27, 0.25, 0.27, C.argila, 7); tubo(vx, vz, 0.17, 0.36, 0.5, C.argila, 7); tubo(vx, vz, 0.145, 0.44, 0.505, [0.05, 0.035, 0.025], 0);
function ramo(p, d, comp, r, n) {
  const f = p.map((v, i) => v + d[i] * comp); haste(p, f, r, C.tronco, 0);
  if (n >= 2) { const q = 17 + Math.floor(rnd() * 7); for (let i = 0; i < q; i++) { const t = 0.15 + 0.9 * rnd(), c = p.map((v, k) => v + d[k] * comp * t), e = [rnd() - 0.5, rnd() * 0.7 - 0.2, rnd() - 0.5], m = Math.hypot(...e), g = 0.04 + rnd() * 0.035, fim = c.map((v, k) => v + (e[k] / m) * g); haste(c, fim, 0.0042 + rnd() * 0.002, C.oliva.map((v) => v * (0.75 + rnd() * 0.9)), 0, { spec: 1, rug: 0.5 }); } }
  if (n >= 4) return;
  const nf = n === 0 ? 4 : 3; for (let i = 0; i < nf; i++) { const e = [d[0] + (rnd() - 0.5) * 1.5, d[1] * 0.75 + rnd() * 0.45, d[2] + (rnd() - 0.5) * 1.3], m = Math.hypot(...e); ramo(f, e.map((v) => v / m), comp * (0.52 + rnd() * 0.22), r * 0.6, n + 1); }
}
ramo([vx, 0.48, vz], [0.05, 0.99, -0.03], 0.62, 0.017, 0);
// o comando: um so, na faixa de reboco ao lado do painel
const kx = 3.6, ky = AMBIENTE === "suite" ? 1.36 : 1.12;
macio(kx - 0.036, ky - 0.062, 0, kx + 0.036, ky + 0.062, 0.007, 0.0025, C.bronze, 0, { spec: 1, rug: 0.34 });
for (let i = 0; i < 4; i++) { const y = ky + 0.0425 - i * 0.0283; macio(kx - 0.029, y - 0.0125, 0.004, kx + 0.029, y + 0.0125, 0.0105, 0.0016, C.bronze.map((v) => v * 1.35), 0, { spec: 1, rug: 0.28 }); }
bola(kx - 0.0225, ky + 0.0425, 0.0106, 0.0014, 0.0016, 0.0008, [0.9, 0.9, 0.9], 0, { grupo: "sanca", brilho: [3, 2.4, 1.6] });

// ---------------------------------------------------------------- luzes
luz("ceu", [-0.29, 1.32, 2.7], [0, 0, -1.93], [0, 1.28, 0], [6.6, 7.4, 8.4]);
luz("sanca", [3.1, A + 0.13, 0.09], [3.0, 0, 0], [0, 0, 0.03], quente(62));
luz("banco", [5.37, 0.292, 0.12], [0.72, 0, 0], [0, 0, 0.012], quente(60));
export const SOL = [-0.62, 0.235, 0.56];
export const CAMERAS = {
  aberta: { olho: [2.98, 1.2, 6.95], alvo: [2.98, 1.2, 0], campo: 51.5, w: 1400, h: 1000, sobe: 0.02 },
  comando: { olho: [3.42, 1.14, 0.92], alvo: [3.585, 1.125, 0], campo: 30, w: 900, h: 900, foco: 1.03, abre: 0.006 },
  canto: { olho: [4.3, 1.1, 5.2], alvo: [5.2, 0.98, 0.4], campo: 28, w: 810, h: 990, foco: 4.6, abre: 0.02 },
  mesa: { olho: [3.35, 0.95, 4.3], alvo: [2.15, 0.36, 1.9], campo: 27, w: 810, h: 990, foco: 2.7, abre: 0.02 },
  globos: { olho: [3.95, 1.3, 4.9], alvo: [2.75, 1.12, 1.9], campo: 27, w: 810, h: 990, foco: 3.0, abre: 0.015 },
  cabeceira: { olho: [2.2, 1.0, 2.75], alvo: [3.22, 0.78, 0.15], campo: 30, w: 810, h: 990, foco: 2.6, abre: 0.01 },
};
