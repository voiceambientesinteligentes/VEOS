// Arquivos que a primeira tela precisa: segue os `import ... from "./x.js"` a partir do js/main.js (os import() das telas
// que abrem sob demanda ficam de fora). O build-web.mjs pede todos de uma vez no index.html; sem isso o navegador so
// descobre um nivel de cada vez e a abertura espera varias idas e voltas ao servidor.
import { posix } from "node:path";

const IMPORTA = /^\s*(?:import|export)\s[^"';]*?from\s*"(\.[^"]+)"|^\s*import\s*"(\.[^"]+)"/gm;

/** ler(caminho) devolve o texto do arquivo; a ordem de saida e a da descoberta (main.js primeiro). */
export function modulosDaPrimeiraTela(ler, entrada = "js/main.js") {
  const vistos = new Set([entrada]);
  for (const arq of vistos) for (const m of ler(arq).matchAll(IMPORTA)) vistos.add(posix.join(posix.dirname(arq), m[1] ?? m[2]));
  return [...vistos];
}

/** index.html com um <link rel="modulepreload"> por arquivo, logo antes de </head>. */
export const comPreCarga = (html, arquivos) => html.replace("</head>", `${arquivos.map((a) => `  <link rel="modulepreload" href="${a}">`).join("\n")}\n</head>`);
