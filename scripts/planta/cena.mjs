// APARTAMENTO-TIPO DA VOICE em 3D (inventado; não é a planta de nenhum cliente). Medidas em metros: x para a direita, z para a
// frente, y para cima. Só dados: quem desenha é tracar.mjs. Cada luz pertence a um grupo, calculado em separado, para a cena
// acender e apagar por ambiente sem calcular de novo.
export const GRUPOS = ["noite", "suite", "banho", "quarto", "escritorio", "sala", "tv", "cozinha", "varanda", "dia"];
const G = Object.fromEntries(GRUPOS.map((g, i) => [g, i]));
const H = 1.15; // paredes cortadas, como maquete
const COR = {
  parede: [0.74, 0.72, 0.69], topo: [0.2, 0.21, 0.23], nogueira: [0.3, 0.17, 0.09], carvalho: [0.52, 0.36, 0.22], linho: [0.72, 0.68, 0.62], branco: [0.83, 0.82, 0.8],
  grafite: [0.07, 0.075, 0.085], pedra: [0.62, 0.6, 0.57], azul: [0.03, 0.17, 0.27], sofa: [0.42, 0.39, 0.35], tapete: [0.6, 0.55, 0.48], folha: [0.07, 0.17, 0.06], vaso: [0.2, 0.19, 0.18], base: [0.014, 0.016, 0.02],
};
export const objetos = [], luzes = [];
let sala = "geral";
// tipo: 0 caixa, 1 elipsoide, 2 cilindro em pé | textura: 0 lisa, 1 assoalho, 2 porcelanato, 3 deck, 4 tecido, 5 pedra, 6 parede
const pecas = { caixa: 0, bola: 1, tubo: 2 };
function por(forma, x0, y0, z0, x1, y1, z1, cor, textura = 0, luz = null) {
  objetos.push({ sala, tipo: pecas[forma], min: [x0, y0, z0], max: [x1, y1, z1], cor, textura, brilho: luz?.cor ?? [0, 0, 0], grupo: luz ? G[luz.grupo] : -1 });
}
const caixa = (...a) => por("caixa", ...a);
const bola = (x, y, z, rx, ry, rz, cor, textura = 0, luz = null) => por("bola", x - rx, y - ry, z - rz, x + rx, y + ry, z + rz, cor, textura, luz);
const tubo = (x, z, r, y0, y1, cor, textura = 0, luz = null) => por("tubo", x - r, y0, z - r, x + r, y1, z + r, cor, textura, luz);
const parede = (x0, z0, x1, z1, h = H) => caixa(x0, 0, z0, x1, h, z1, COR.parede, 6);
/** Luz retangular: centro, meios-lados u e v (o lado que ilumina é u × v) e cor (intensidade). */
const luz = (grupo, c, u, v, cor) => luzes.push({ grupo: G[grupo], c, u, v, cor });
const teto = (grupo, x0, z0, x1, z1, cor) => luz(grupo, [(x0 + x1) / 2, H - 0.02, (z0 + z1) / 2], [(x1 - x0) / 2, 0, 0], [0, 0, (z1 - z0) / 2], cor);
const quente = (k) => [1.0 * k, 0.62 * k, 0.3 * k], neutra = (k) => [1.0 * k, 0.78 * k, 0.55 * k], fria = (k) => [0.35 * k, 0.62 * k, 1.0 * k];
function planta(x, z, a = 0.5, r = 0.2) {
  tubo(x, z, r * 0.62, 0, 0.26, COR.vaso);
  for (let i = 0; i < 7; i++) { const t = i * 2.4; bola(x + Math.cos(t) * r * 0.55, 0.26 + a * (0.3 + (i % 3) * 0.24), z + Math.sin(t) * r * 0.55, r * 0.52, r * 0.62, r * 0.52, COR.folha, 4); }
}
function cama(x, larg, manta, cab = COR.nogueira) {
  caixa(x - larg / 2 - 0.55, 0, 0.0, x + larg / 2 + 0.55, 0.98, 0.1, cab);
  caixa(x - larg / 2, 0.06, 0.12, x + larg / 2, 0.28, 2.18, COR.grafite);
  caixa(x - larg / 2 + 0.03, 0.28, 0.14, x + larg / 2 - 0.03, 0.5, 2.15, COR.branco, 4);
  caixa(x - larg / 2 - 0.03, 0.3, 0.86, x + larg / 2 + 0.03, 0.56, 2.2, COR.linho, 4);
  caixa(x - larg / 2 - 0.05, 0.3, 1.52, x + larg / 2 + 0.05, 0.585, 2.03, manta, 4);
  for (const s of [-1, 1]) { bola(x + s * larg * 0.24, 0.6, 0.4, larg * 0.2, 0.11, 0.2, COR.branco, 4); bola(x + s * larg * 0.2, 0.63, 0.66, larg * 0.15, 0.1, 0.15, manta, 4); }
  for (const s of [-1, 1]) { const m = x + s * (larg / 2 + 0.3); caixa(m - 0.2, 0.12, 0.12, m + 0.2, 0.42, 0.48, COR.carvalho); }
}

// ---------------------------------------------------------------- base, pisos e paredes
caixa(-60, -0.62, -60, 74, -0.42, 70, COR.base);
caixa(-0.3, -0.42, -0.3, 14.3, -0.03, 10.3, [0.16, 0.165, 0.175]);
sala = "suite"; caixa(0, -0.03, 0, 4.6, 0, 4.28, COR.carvalho, 1);
sala = "banho"; caixa(4.6, -0.03, 0, 6.8, 0, 4.28, COR.pedra, 2);
sala = "quarto"; caixa(6.8, -0.03, 0, 10.4, 0, 4.28, COR.carvalho, 1);
sala = "escritorio"; caixa(10.4, -0.03, 0, 14, 0, 4.28, COR.carvalho, 1);
sala = "sala"; caixa(0, -0.03, 4.28, 8.8, 0, 8.4, COR.carvalho, 1);
sala = "cozinha"; caixa(8.8, -0.03, 4.28, 14, 0, 10, COR.pedra, 2);
sala = "varanda"; caixa(0, -0.03, 8.4, 8.8, 0, 10, COR.nogueira, 3);
sala = "paredes";
parede(-0.16, -0.16, 14.16, 0);
parede(-0.16, 0, 0, 1.0); parede(-0.16, 1.0, 0, 3.0, 0.4); parede(-0.16, 3.0, 0, 8.5); parede(-0.16, 8.5, 0, 10.1, 0.4);
parede(14, 0, 14.16, 1.2); parede(14, 1.2, 14.16, 3.0, 0.4); parede(14, 3.0, 14.16, 10.16);
parede(8.8, 10, 14.16, 10.14, 0.32); parede(-0.16, 10, 8.8, 10.1, 0.32);
parede(0, 4.2, 3.55, 4.34); parede(4.45, 4.2, 7.05, 4.34); parede(7.95, 4.2, 10.75, 4.34); parede(11.65, 4.2, 14, 4.34);
parede(4.53, 0, 4.67, 2.75); parede(4.53, 3.6, 4.67, 4.2); parede(6.73, 0, 6.87, 4.2); parede(10.33, 0, 10.47, 4.2);
parede(0, 8.33, 0.45, 8.47); parede(8.3, 8.33, 8.8, 8.47); parede(8.73, 8.4, 8.87, 10);

// ---------------------------------------------------------------- suíte
sala = "suite";
caixa(0.5, 0, 1.25, 4.1, 0.025, 3.2, COR.tapete, 4);
cama(2.3, 1.85, COR.azul);
for (const x of [1.08, 3.52]) bola(x, 0.72, 0.3, 0.075, 0.1, 0.075, COR.branco, 0, { grupo: "suite", cor: quente(26) });
caixa(1.5, 0, 2.36, 3.1, 0.36, 2.72, COR.sofa, 4);
planta(0.35, 3.85, 0.55, 0.24);
teto("suite", 0.7, 0.9, 3.9, 3.3, quente(3.0));
luz("suite", [2.3, 1.0, 0.13], [1.4, 0, 0], [0, 0, 0.03], quente(46));
for (const x of [1.08, 3.52]) luz("suite", [x, 0.6, 0.3], [0.1, 0, 0], [0, 0, 0.1], quente(30));
// ---------------------------------------------------------------- banho
sala = "banho";
caixa(4.85, 0.3, 0.02, 6.55, 0.78, 0.52, COR.nogueira); caixa(4.82, 0.78, 0.0, 6.58, 0.83, 0.55, COR.branco, 5);
for (const x of [5.25, 6.15]) bola(x, 0.86, 0.28, 0.2, 0.07, 0.15, COR.branco);
caixa(4.9, 0.9, 0.0, 6.5, 1.13, 0.03, [0.5, 0.55, 0.58]);
bola(6.12, 0.27, 2.0, 0.46, 0.36, 0.86, COR.branco); bola(6.12, 0.46, 2.0, 0.36, 0.2, 0.74, [0.3, 0.42, 0.46]);
tubo(5.05, 1.75, 0.2, 0, 0.4, COR.branco); caixa(4.72, 0, 1.55, 4.92, 0.62, 1.95, COR.branco);
teto("banho", 5.0, 0.6, 6.4, 3.4, neutra(3.2));
luz("banho", [5.7, 1.1, 0.06], [0.8, 0, 0], [0, 0, 0.04], neutra(34));
// ---------------------------------------------------------------- quarto
sala = "quarto";
caixa(7.05, 0, 1.2, 9.7, 0.025, 3.1, [0.5, 0.52, 0.55], 4);
cama(8.3, 1.6, [0.45, 0.4, 0.33], COR.sofa);
caixa(9.82, 0, 0.05, 10.32, 1.12, 3.0, COR.linho); for (const z of [0.78, 1.52, 2.26]) caixa(9.8, 0.03, z, 9.825, 1.1, z + 0.02, COR.grafite);
planta(7.15, 3.8, 0.4, 0.2);
teto("quarto", 7.3, 0.9, 9.6, 3.3, quente(3.1));
luz("quarto", [8.3, 1.0, 0.13], [1.2, 0, 0], [0, 0, 0.03], quente(42));
// ---------------------------------------------------------------- escritório
sala = "escritorio";
caixa(11.0, 0, 1.0, 13.5, 0.025, 3.0, COR.tapete, 4);
caixa(10.62, 0, 0.02, 13.82, 0.06, 0.36, COR.nogueira); for (const y of [0.36, 0.72, 1.08]) caixa(10.62, y, 0.02, 13.82, y + 0.035, 0.36, COR.nogueira);
for (let i = 0; i < 26; i++) { const x = 10.72 + i * 0.118, n = i % 3; if (i % 7 === 5) continue; caixa(x, n ? 0.395 : 0.755, 0.08, x + 0.085, (n ? 0.395 : 0.755) + 0.2 + ((i * 7) % 5) * 0.022, 0.3, [COR.linho, COR.azul, COR.sofa, COR.branco, COR.nogueira][i % 5]); }
caixa(11.2, 0.7, 1.35, 13.3, 0.75, 2.1, COR.nogueira); for (const x of [11.25, 13.2]) caixa(x, 0, 1.42, x + 0.05, 0.7, 2.03, COR.grafite);
caixa(11.75, 0.8, 1.47, 12.75, 1.14, 1.5, COR.grafite); caixa(11.78, 0.82, 1.5, 12.72, 1.12, 1.505, [0.05, 0.06, 0.08], 0, { grupo: "escritorio", cor: fria(1.5) });
tubo(12.25, 2.5, 0.27, 0.42, 0.52, COR.grafite); tubo(12.25, 2.5, 0.04, 0, 0.42, COR.grafite); caixa(12.0, 0.5, 2.7, 12.5, 0.95, 2.76, COR.grafite);
planta(13.6, 3.75, 0.5, 0.22);
teto("escritorio", 11.0, 0.8, 13.5, 3.3, neutra(2.9));
luz("escritorio", [12.2, 1.07, 0.38], [1.55, 0, 0], [0, 0, 0.02], quente(44));
// ---------------------------------------------------------------- sala
sala = "sala";
caixa(0.75, 0, 4.95, 4.35, 0.025, 8.1, COR.tapete, 4);
for (let i = 0; i < 20; i++) caixa(0, 0, 5.1 + i * 0.15, 0.07, 1.13, 5.2 + i * 0.15, COR.nogueira);
caixa(0.05, 0.12, 5.3, 0.48, 0.38, 7.9, COR.grafite);
caixa(0.08, 0.46, 5.85, 0.12, 1.1, 7.35, COR.grafite); caixa(0.12, 0.48, 5.88, 0.125, 1.08, 7.32, [0.03, 0.03, 0.04], 0, { grupo: "tv", cor: fria(2.4) });
caixa(3.0, 0.08, 5.1, 3.95, 0.4, 7.95, COR.sofa, 4); caixa(3.85, 0.08, 5.1, 4.12, 0.76, 7.95, COR.sofa, 4); caixa(2.05, 0.08, 5.1, 3.0, 0.4, 5.95, COR.sofa, 4);
for (const z of [5.1, 7.75]) caixa(3.0, 0.08, z, 4.0, 0.58, z + 0.2, COR.sofa, 4);
for (const [z, c] of [[5.62, COR.linho], [6.1, COR.azul], [7.0, COR.linho], [7.45, COR.azul]]) bola(3.74, 0.58, z, 0.11, 0.2, 0.22, c, 4);
tubo(1.85, 6.85, 0.48, 0.28, 0.34, COR.nogueira); tubo(1.85, 6.85, 0.08, 0, 0.28, COR.grafite); tubo(1.4, 7.35, 0.28, 0.2, 0.25, COR.pedra, 5); tubo(1.4, 7.35, 0.05, 0, 0.2, COR.grafite);
caixa(4.18, 0, 5.5, 4.52, 0.66, 7.5, COR.nogueira);
tubo(4.35, 6.5, 0.1, 0.66, 0.82, [0.12, 0.13, 0.15]); // o Echo
planta(0.4, 4.75, 0.6, 0.24); planta(4.35, 8.0, 0.45, 0.2);
caixa(5.45, 0.7, 5.75, 7.95, 0.76, 6.85, COR.nogueira); for (const x of [5.8, 7.5]) caixa(x, 0, 6.1, x + 0.1, 0.7, 6.5, COR.grafite);
for (const x of [5.85, 6.7, 7.55]) for (const s of [-1, 1]) { const z = 6.3 + s * 0.85; caixa(x - 0.22, 0.36, z - 0.22, x + 0.22, 0.45, z + 0.22, COR.linho, 4); caixa(x - 0.22, 0.45, z + s * 0.2 - 0.03, x + 0.22, 0.84, z + s * 0.2 + 0.03, COR.linho, 4); for (const [a, b] of [[-0.18, -0.18], [0.18, 0.18], [-0.18, 0.18], [0.18, -0.18]]) caixa(x + a - 0.015, 0, z + b - 0.015, x + a + 0.015, 0.36, z + b + 0.015, COR.grafite); }
bola(6.7, 0.84, 6.3, 0.2, 0.08, 0.2, COR.vaso);
caixa(5.7, 1.08, 6.27, 7.7, 1.11, 6.33, COR.grafite, 0, { grupo: "sala", cor: quente(16) });
teto("sala", 1.0, 5.0, 4.6, 8.0, quente(2.3)); teto("sala", 5.4, 4.9, 8.4, 7.9, quente(2.3));
luz("sala", [6.7, 1.06, 6.3], [1.0, 0, 0], [0, 0, 0.04], quente(38));
luz("sala", [0.1, 0.1, 6.6], [0, 0, 1.3], [0.05, 0, 0], quente(34));
luz("tv", [0.14, 0.78, 6.6], [0, 0.3, 0], [0, 0, 0.72], fria(9)); // tela virada para o sofá
// ---------------------------------------------------------------- cozinha
sala = "cozinha";
caixa(11.3, 0, 4.36, 13.95, 1.13, 4.98, COR.grafite); for (const x of [11.95, 12.6, 13.25]) caixa(x, 0.04, 4.975, x + 0.015, 1.1, 4.985, COR.pedra);
caixa(13.38, 0, 5.05, 13.98, 0.86, 9.8, COR.nogueira); caixa(13.34, 0.86, 5.05, 14, 0.91, 9.8, COR.branco, 5);
caixa(13.5, 0.912, 6.2, 13.86, 0.918, 6.85, COR.grafite); caixa(13.48, 0.912, 7.9, 13.86, 0.918, 8.5, COR.grafite);
caixa(10.75, 0, 6.0, 11.7, 0.86, 9.0, COR.nogueira); caixa(10.5, 0.86, 5.9, 11.76, 0.92, 9.1, COR.branco, 5);
for (const z of [6.45, 7.2, 7.95, 8.7]) { tubo(10.1, z, 0.19, 0.6, 0.68, COR.sofa, 4); tubo(10.1, z, 0.025, 0, 0.6, COR.grafite); tubo(10.1, z, 0.15, 0, 0.02, COR.grafite); }
for (const z of [6.5, 7.5, 8.5]) bola(11.1, 1.18, z, 0.1, 0.1, 0.1, COR.branco, 0, { grupo: "cozinha", cor: quente(17) });
bola(11.2, 0.96, 6.9, 0.17, 0.06, 0.17, COR.vaso); planta(13.65, 9.45, 0.3, 0.13);
caixa(9.0, 0, 4.36, 9.75, 1.12, 4.86, COR.grafite); // rack
for (let i = 0; i < 6; i++) { caixa(9.06, 0.14 + i * 0.16, 4.855, 9.69, 0.25 + i * 0.16, 4.865, [0.13, 0.14, 0.16]); for (let k = 0; k < 5; k++) caixa(9.12 + k * 0.1, 0.18 + i * 0.16, 4.865, 9.155 + k * 0.1, 0.215 + i * 0.16, 4.87, COR.azul, 0, { grupo: "noite", cor: [0.1, 0.9, 1.5] }); }
teto("cozinha", 9.4, 5.4, 13.4, 9.4, neutra(2.5));
for (const z of [6.5, 7.5, 8.5]) luz("cozinha", [11.1, 1.05, z], [0.1, 0, 0], [0, 0, 0.1], quente(34));
luz("cozinha", [12.6, 1.1, 5.05], [1.2, 0, 0], [0, 0, 0.03], quente(30));
// ---------------------------------------------------------------- varanda
sala = "varanda";
for (const x of [1.6, 3.3]) { caixa(x - 0.36, 0.1, 8.75, x + 0.36, 0.28, 9.65, COR.linho, 4); caixa(x - 0.36, 0.28, 8.7, x + 0.36, 0.62, 8.86, COR.linho, 4); caixa(x - 0.4, 0, 8.7, x + 0.4, 0.1, 9.7, COR.nogueira); }
tubo(2.45, 9.2, 0.22, 0.28, 0.32, COR.pedra, 5); tubo(2.45, 9.2, 0.03, 0, 0.28, COR.grafite);
for (const x of [0.4, 4.6, 5.3, 6.0, 8.3]) planta(x, 9.6, 0.4, 0.22);
caixa(5.0, 0, 8.65, 7.9, 0.42, 9.05, COR.sofa, 4); caixa(5.0, 0.42, 8.6, 7.9, 0.68, 8.74, COR.sofa, 4);
teto("varanda", 0.5, 8.7, 8.4, 9.8, quente(2.6));
luz("varanda", [4.4, 0.3, 9.97], [4.2, 0, 0], [0, 0.02, 0], quente(20));

// de onde se olha: a casa toda (animações, proposta e página) e os detalhes quadrados dos cartões do e-mail
export const CAMERAS = {
  casa: { alvo: [7.0, 0, 5.2], giro: -13, altura: 57, longe: 40, campo: 25.4, forma: 0.72 },
  sala: { alvo: [2.5, 0.25, 6.45], giro: 24, altura: 40, longe: 16, campo: 17, forma: 1 },
  jantar: { alvo: [6.7, 0.5, 6.3], giro: -22, altura: 34, longe: 16, campo: 13, forma: 1 },
  cozinha: { alvo: [11.3, 0.5, 7.2], giro: -30, altura: 38, longe: 18, campo: 15, forma: 1 },
  suite: { alvo: [2.3, 0.4, 1.35], giro: -18, altura: 42, longe: 15, campo: 17, forma: 1 },
  escritorio: { alvo: [12.2, 0.55, 1.3], giro: -16, altura: 40, longe: 15, campo: 15, forma: 1 },
  rack: { alvo: [9.6, 0.5, 5.0], giro: -28, altura: 30, longe: 12, campo: 11, forma: 1 },
};
/** Pontos da casa usados pelos desenhos por cima (balão da Alexa, ícones, dutos). */
export const PONTOS = {
  echo: [4.35, 0.84, 6.5], rack: [9.38, 1.12, 4.6], rackpe: [9.38, 0.02, 4.95], wifi: [6.4, 1.15, 4.75], suite: [2.3, 0.9, 1.8], banho: [5.7, 0.9, 1.9], quarto: [8.3, 0.9, 1.8], escritorio: [12.25, 0.9, 1.7],
  sala: [2.6, 0.9, 6.6], jantar: [6.7, 1.1, 6.3], cozinha: [11.1, 1.1, 7.5], varanda: [2.45, 0.6, 9.2], tv: [0.3, 1.1, 6.6], porta: [9.3, 0.6, 9.6],
  t_suite: [4.0, 0.02, 4.05], t_quarto: [7.4, 0.02, 4.05], t_escritorio: [11.2, 0.02, 4.05], t_sala: [4.9, 0.02, 7.6], t_tv: [0.6, 0.02, 7.95], t_varanda: [4.5, 0.02, 8.6], t_cozinha: [12.6, 0.02, 7.5], c1: [9.38, 0.02, 5.3], c2: [4.9, 0.02, 5.3], c3: [12.6, 0.02, 5.3], c4: [4.0, 0.02, 5.3], c5: [7.4, 0.02, 5.3], c6: [11.2, 0.02, 5.3], c7: [4.9, 0.02, 7.95],
};
