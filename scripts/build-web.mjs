// Monta dist/ (site estatico do VEOS online para a Netlify): estilos e componentes
// reaproveitados do portal local + arquivos proprios de apps/web. Sem dependencias.
import { cpSync, mkdirSync, rmSync } from "node:fs";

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
console.log(`dist/ pronto: ${REUSO.length} itens do portal + apps/web`);
