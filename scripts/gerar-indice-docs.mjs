// Refaz os indices de docs/ (index.md) a partir do cabecalho de cada documento, para a IA ler o indice e abrir so o necessario.
// Formato: Open Knowledge Format 0.3 (skills okf-consume e okf-generate).
// Uso: node scripts/gerar-indice-docs.mjs              (grava)
//      node scripts/gerar-indice-docs.mjs --verificar  (so confere; sai com erro se algum indice estiver velho)
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { camposDe } from "./lib/cabecalho.mjs";

const DOCS = join(dirname(fileURLToPath(import.meta.url)), "..", "docs");
const ORDEM = ["Situação", "Guia", "Referência", "Segurança e backup", "Histórico"]; // tipo novo entra no fim, sozinho
const PASTAS = [
  ["conhecimento", "Conhecimento da VOICE", "O negócio, a marca, as falas do Fernando e as rotinas de cada setor."],
  ["especificacoes", "Especificações", "Desenhos do que ainda não foi construído."],
  ["historico", "Histórico do estado", "O Estado atual dos períodos anteriores, um arquivo por período."],
];
const RAIZ = `---
okf_version: "0.3"
title: "Documentos do VEOS"
description: "Situação, guias, decisões, segurança e histórico do VEOS, o sistema de gestão da VOICE. Comece por aqui e abra só o documento ligado ao pedido."
---

# Documentos do VEOS

Leia só esta página e abra o documento que serve ao pedido. Em arquivo grande, busque o trecho. Este índice é gerado: \`node scripts/gerar-indice-docs.mjs\`.
`;

const semCabecalho = [];
function documentos(pasta) {
  return readdirSync(join(DOCS, pasta)).filter((f) => f.endsWith(".md") && !["index.md", "log.md"].includes(f)).sort().flatMap((f) => {
    const campos = camposDe(readFileSync(join(DOCS, pasta, f), "utf8"));
    if (!campos) { semCabecalho.push(join("docs", pasta, f)); return []; }
    return [{ ...campos, f }];
  });
}
const linha = (d) => `* [${d.title ?? d.f}](${encodeURI(d.f)}) - ${d.description ?? "sem descrição"}`;

const raiz = documentos("");
const tipos = [...ORDEM, ...new Set(raiz.map((d) => d.type).filter((t) => !ORDEM.includes(t)))];
const saidas = new Map();
saidas.set("index.md", [RAIZ,
  ...tipos.map((t) => [t, raiz.filter((d) => d.type === t)]).filter(([, l]) => l.length).map(([t, l]) => `## ${t}\n\n${l.map(linha).join("\n")}\n`),
  `## Pastas\n\n${PASTAS.map(([p, t, d]) => `* [${t}](${p}/index.md) - ${d}`).join("\n")}
* [Painel residencial](entrega-painel-residencial/sistema/CONECTAR-VEOS.md) - Bancada do técnico e painel do morador; os protocolos de instalação estão na mesma pasta.\n`].join("\n"));
for (const [p, t] of PASTAS) saidas.set(`${p}/index.md`, `# ${t}\n\n${documentos(p).map(linha).join("\n")}\n`);

const velhos = [...saidas].filter(([f, t]) => !existsSync(join(DOCS, f)) || readFileSync(join(DOCS, f), "utf8").replace(/\r\n/g, "\n") !== t);
if (semCabecalho.length) console.log(`Sem cabeçalho, fora do índice:\n  ${semCabecalho.join("\n  ")}`);
if (process.argv.includes("--verificar")) {
  console.log(velhos.length ? `Índice velho: ${velhos.map(([f]) => f).join(", ")}. Rode: node scripts/gerar-indice-docs.mjs` : "Índices em dia.");
  process.exitCode = velhos.length ? 1 : 0;
} else {
  for (const [f, t] of velhos) writeFileSync(join(DOCS, f), t);
  console.log(velhos.length ? `Atualizados: ${velhos.map(([f]) => f).join(", ")}` : "Índices já estavam em dia.");
}
