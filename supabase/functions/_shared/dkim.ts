// CONFERENCIA DA ASSINATURA DE UM E-MAIL (DKIM, RFC 6376), sem dependencias. Prova que o e-mail saiu mesmo do dominio do
// remetente e que assunto, destinatario, corpo e anexos nao foram mexidos. E o que protege a caixa tecnologia@: o endereco
// de entrada e publico, entao so entra o que o Gmail da VOICE ou o proprio VEOS assinaram (nenhum segredo para guardar).
// So rsa-sha256 (Gmail e Brevo). Assinatura parcial do corpo (l=), vencida ou sem From/To assinados nao vale.
import { Buffer } from "node:buffer";

type Campo = { nome: string; bruto: string };
type Tags = Record<string, string>;
export type Conferencia = { ok: boolean; motivo?: string; dominio?: string; de?: string; para?: string[]; assinatura?: string };

const ENDERECO = /[^\s<>,;:"'()]+@[^\s<>,;:"'()]+/g;
export const enderecosDe = (v: string) => [...new Set((v.match(ENDERECO) ?? []).map((e) => e.toLowerCase()))];

function separar(bruto: Uint8Array) {
  let s = Buffer.from(bruto).toString("latin1");
  if (/(^|[^\r])\n/.test(s.slice(0, 20_000))) s = s.replace(/\r?\n/g, "\r\n");
  const i = s.indexOf("\r\n\r\n");
  const cab = i < 0 ? s : s.slice(0, i), corpo = i < 0 ? "" : s.slice(i + 4), campos: Campo[] = [];
  for (const l of cab.split("\r\n")) {
    if (/^[ \t]/.test(l) && campos.length) campos[campos.length - 1].bruto += `\r\n${l}`;
    else if (l.includes(":")) campos.push({ nome: l.slice(0, l.indexOf(":")).trim().toLowerCase(), bruto: l });
  }
  return { campos, corpo };
}
const valor = (c: Campo) => c.bruto.slice(c.bruto.indexOf(":") + 1).replace(/\r\n(?=[ \t])/g, "").trim();
const tags = (v: string): Tags => Object.fromEntries(v.split(";").map((p) => [p.slice(0, p.indexOf("=")).trim(), p.slice(p.indexOf("=") + 1).replace(/\s+/g, "")]).filter(([k]) => k));

export function corpoCanonico(corpo: string, modo: string) {
  const s0 = modo === "relaxed" ? corpo.replace(/[ \t]+/g, " ").replace(/ (?=\r\n|$)/g, "") : corpo; // nesta ordem o custo e linear
  let s = s0;
  let fim = s.length;
  while (s.startsWith("\r\n", fim - 2) && fim >= 2) fim -= 2;
  s = s.slice(0, fim);
  return s ? `${s}\r\n` : modo === "relaxed" ? "" : "\r\n";
}
export function campoCanonico(c: Campo, modo: string) {
  if (modo !== "relaxed") return c.bruto;
  return `${c.nome}:${c.bruto.slice(c.bruto.indexOf(":") + 1).replace(/\r\n/g, "").replace(/[ \t]+/g, " ").trim()}`;
}
const bytes = (s: string) => new Uint8Array(Buffer.from(s, "latin1"));

/** buscarTxt(nome) devolve os registros TXT do nome (cada um ja com os pedacos juntos). */
export async function conferirDkim(bruto: Uint8Array, buscarTxt: (nome: string) => Promise<string[]>, agora = Date.now()): Promise<Conferencia> {
  const { campos, corpo } = separar(bruto);
  if (campos.reduce((n, c) => n + c.bruto.length, 0) > 200_000) return { ok: false, motivo: "cabeçalho grande demais" };
  const dos = (n: string) => campos.filter((c) => c.nome === n);
  if (dos("from").length !== 1 || dos("to").length !== 1 || dos("subject").length > 1) return { ok: false, motivo: "cabeçalho fora do padrão" };
  const de = enderecosDe(valor(dos("from")[0])).at(-1) ?? "", dominioDe = de.split("@")[1] ?? "";
  if (!dominioDe) return { ok: false, motivo: "sem remetente" };
  let motivo = "sem assinatura do domínio do remetente";
  for (const assin of dos("dkim-signature").slice(0, 6)) {
    const t = tags(valor(assin)), d = (t.d ?? "").toLowerCase();
    if (!d || !(dominioDe === d || dominioDe.endsWith(`.${d}`))) continue;
    if (/^cf\d{4}-\d+$/.test(t.s ?? "")) continue; // a Cloudflare assina com o dominio tudo o que ela repassa: nao prova quem escreveu
    const [modoCab, modoCorpo = "simple"] = (t.c || "simple/simple").split("/"), nomes = (t.h ?? "").toLowerCase().split(":");
    if (t.a !== "rsa-sha256" || t.l !== undefined || !/^[A-Za-z0-9._-]{1,100}$/.test(t.s ?? "")) { motivo = "tipo de assinatura não aceito"; continue; }
    if (!nomes.includes("from") || !nomes.includes("to")) { motivo = "remetente ou destinatário sem assinatura"; continue; }
    if (t.x && Number(t.x) * 1000 < agora) { motivo = "assinatura vencida"; continue; }
    const resumo = Buffer.from(await crypto.subtle.digest("SHA-256", bytes(corpoCanonico(corpo, modoCorpo)))).toString("base64");
    if (resumo !== t.bh) { motivo = "conteúdo alterado depois da assinatura"; continue; }
    // cada nome repetido em h= pega a ocorrencia seguinte, de baixo para cima; nome que nao existe nao conta
    const usados = new Map<string, number>(), linhas: string[] = [];
    for (const n of nomes) {
      const lista = dos(n), k = usados.get(n) ?? 0;
      usados.set(n, k + 1);
      if (k < lista.length) linhas.push(campoCanonico(lista[lista.length - 1 - k], modoCab));
    }
    const semB = { nome: assin.nome, bruto: assin.bruto.replace(/([;:\s]b\s*=)[^;]*/, "$1") };
    const assinado = `${linhas.map((l) => `${l}\r\n`).join("")}${campoCanonico(semB, modoCab)}`;
    for (const txt of await buscarTxt(`${t.s}._domainkey.${d}`)) {
      const p = tags(txt).p;
      if (!p) continue;
      try {
        const chave = await crypto.subtle.importKey("spki", new Uint8Array(Buffer.from(p, "base64")), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
        if (await crypto.subtle.verify("RSASSA-PKCS1-v1_5", chave, new Uint8Array(Buffer.from(t.b ?? "", "base64")), bytes(assinado)))
          return { ok: true, dominio: d, de, para: enderecosDe(valor(dos("to")[0])), assinatura: `${t.bh}|${t.b}` };
      } catch { /* chave em formato inesperado: tenta a proxima */ }
    }
    motivo = "assinatura não confere";
  }
  return { ok: false, motivo, de };
}

/** TXT pelo DNS da Cloudflare (HTTPS). Falha de rede vira erro: quem chama responde 503 e o e-mail segue para a reserva. */
export async function buscarTxtDns(nome: string): Promise<string[]> {
  const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(nome)}&type=TXT`, { headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`dns ${r.status}`);
  const d = await r.json();
  return (d.Answer ?? []).filter((a: { type: number }) => a.type === 16).map((a: { data: string }) => [...a.data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]).join("") || a.data);
}
