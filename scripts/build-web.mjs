// Monta dist/ (site estatico do VEOS online para a Netlify): estilos e componentes
// reaproveitados do portal local + arquivos proprios de apps/web. Sem dependencias.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { comPreCarga, modulosDaPrimeiraTela } from "./lib/pre-carga.mjs";

const PORTAL = "apps/portal/web";
const REUSO = [
  "css", "favicon.svg",
  "js/domain/format.js", "js/domain/controls.js", "js/domain/rooms.js",
  "js/ui/dom.js", "js/ui/motion.js", "js/ui/shell.js", "js/ui/views/cfo_vigia.js",
];
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
for (const p of REUSO) cpSync(`${PORTAL}/${p}`, `dist/${p}`, { recursive: true });
cpSync("apps/web", "dist", { recursive: true });
// kit do painel do morador e o adaptador da bancada: mesma origem usada pela estacao do tecnico (docs/entrega-painel-residencial)
const ENTREGA = "docs/entrega-painel-residencial";
for (const [de, para] of [["sistema/painel/voice-casa.js", "kit/voice-casa.js"], ["referencias/Soft_UI_Claro.css", "kit/soft.css"], ["sistema/INSTALAR.md", "kit/INSTALAR.md"], ["sistema/instalar-recursos.ps1", "kit/instalar-recursos.ps1"], ["sistema/veos.js", "js/kit/veos.js"]]) cpSync(`${ENTREGA}/${de}`, `dist/${para}`);
// a abertura pede de uma vez todos os arquivos da primeira tela (em vez de descobrir um nivel por vez)
const ler = (a) => readFileSync(`dist/${a}`, "utf8");
// o painel (#/inicio) abre junto com o VEOS, mas e baixado sob demanda: entra na mesma lista
const primeiros = [...new Set([...modulosDaPrimeiraTela(ler), ...modulosDaPrimeiraTela(ler, "js/ui/views/inicio.js")])];
writeFileSync("dist/index.html", comPreCarga(readFileSync("dist/index.html", "utf8"), primeiros));
console.log(`dist/ pronto: ${REUSO.length} itens do portal + apps/web, ${primeiros.length} arquivos na abertura`);
