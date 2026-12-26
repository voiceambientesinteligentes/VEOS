// REGRA: o append do navegador escreve a palavra "null" na tela quando recebe null, undefined ou false. Peca que pode faltar
// ("tem ? painel : null") entra por h() ou por por(elemento, ...) de ui/dom.js, que pulam o vazio. Este teste le o codigo das telas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const RAIZ = new URL("../../apps/", import.meta.url);
const CHAMADA = /\.(append|prepend|after|before|replaceWith|replaceChildren)\(/g;
const PODE_FALTAR = /\?\s*(null|undefined|false)\s*:|:\s*(null|undefined|false)\s*$|&&/;

/** Pula texto entre aspas, crase, comentario ou expressao regular que comeca em i; devolve onde termina (ou i, se nao e nada disso). */
function pular(t, i, antes) {
  const c = t[i];
  if (c === "/" && t[i + 1] === "/") return t.indexOf("\n", i);
  if (c === "/" && t[i + 1] === "*") return t.indexOf("*/", i) + 1;
  const regex = c === "/" && "(,=:[!&|?{};>".includes(antes);
  if (!regex && !"\"'`".includes(c)) return i;
  for (let k = i + 1, classe = false; k < t.length; k++) {
    if (t[k] === "\\") k++;
    else if (regex && t[k] === "[") classe = true;
    else if (regex && t[k] === "]") classe = false;
    else if (c === "`" && t[k] === "$" && t[k + 1] === "{") k = argumentos(t, k + 2).fim;
    else if (t[k] === c && !classe) return k;
  }
  return t.length;
}
/** Argumentos de uma chamada (i logo depois do parentese), so o nivel de fora: o que esta dentro de outra chamada nao conta. */
function argumentos(t, i) {
  const lista = [""];
  for (let nivel = 0, antes = "("; i < t.length; i++) {
    const c = t[i], fim = pular(t, i, antes);
    if (fim !== i) { i = fim; antes = "x"; continue; }
    if ("([{".includes(c)) nivel++;
    else if (")]}".includes(c) && nivel-- === 0) break;
    else if (nivel === 0 && c === ",") lista.push("");
    else if (nivel === 0) lista[lista.length - 1] += c;
    if (c.trim()) antes = c;
  }
  return { lista, fim: i };
}
const faltosos = (t) => [...t.matchAll(CHAMADA)].filter((m) => argumentos(t, m.index + m[0].length).lista.some((a) => PODE_FALTAR.test(a.trim())));

test("nenhuma tela entrega ao navegador uma peça que pode ser null", () => {
  const ruins = ["web/js/", "portal/web/js/"].flatMap((d) => readdirSync(new URL(d, RAIZ), { recursive: true }).filter((f) => f.endsWith(".js")).flatMap((f) => {
    const t = readFileSync(fileURLToPath(new URL(d + f.replaceAll("\\", "/"), RAIZ)), "utf8");
    return faltosos(t).map((m) => `${f}:${t.slice(0, m.index).split("\n").length}`);
  }));
  assert.deepEqual(ruins, []);
});
test("a leitura do código reconhece o que falta e o que está certo", () => {
  assert.equal(faltosos('a.append(x ? h("p", null, "(") : null)').length, 1);
  assert.equal(faltosos("a.append(`${b ? `)` : null}`, tem && painel())").length, 1);
  assert.equal(faltosos('a.append(h("p", null, tem ? "x" : null), ...lista.map((i) => i.x ? 1 : null).filter(Boolean))').length, 0);
});
