// Caixa tecnologia@: a assinatura do e-mail (DKIM) decide o que entra. Chaves geradas no teste, enderecos ficticios.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { campoCanonico, conferirDkim, corpoCanonico } from "../../supabase/functions/_shared/dkim.ts";
import { CAIXA_TECNOLOGIA, nomeDeArquivo, podeEntrar, textoDoHtml, tipoDoCorreio } from "../../supabase/functions/_shared/correio.ts";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const TXT = `v=DKIM1; k=rsa; p=${publicKey.export({ type: "spki", format: "der" }).toString("base64")}`;
const dns = (mapa: Record<string, string[]> = { "s1._domainkey.exemplo.test": [TXT] }) => async (n: string) => mapa[n] ?? [];
const b = (s: string) => new Uint8Array(Buffer.from(s, "latin1"));

/** Monta e assina um e-mail (relaxed/relaxed), como o Gmail e a Brevo fazem. */
function email({ de = "Dono <dono@exemplo.test>", para = CAIXA_TECNOLOGIA, corpo = "Quero  mudar o painel \r\n\r\n\r\n", d = "exemplo.test", h = "from:to:subject", extra = "", s = "s1" } = {}) {
  const cab = [["From", de], ["To", para], ["Subject", "Painel  maior"]];
  const base = `v=1; a=rsa-sha256; c=relaxed/relaxed; d=${d}; s=${s};${extra}\r\n h=${h};\r\n bh=${createHash("sha256").update(corpoCanonico(corpo, "relaxed")).digest("base64")}; b=`;
  const linhas = h.split(":").flatMap((n) => { const c = cab.find(([x]) => x.toLowerCase() === n); return c ? [campoCanonico({ nome: n, bruto: `${c[0]}: ${c[1]}` }, "relaxed")] : []; });
  const assinado = `${linhas.map((l) => `${l}\r\n`).join("")}${campoCanonico({ nome: "dkim-signature", bruto: `DKIM-Signature: ${base}` }, "relaxed")}`;
  return `Received: de algum lugar\r\nDKIM-Signature: ${base}${sign("sha256", Buffer.from(assinado, "latin1"), privateKey).toString("base64").replace(/(.{60})/g, "$1\r\n ")}\r\n${cab.map(([n, v]) => `${n}: ${v}`).join("\r\n")}\r\n\r\n${corpo}`;
}

test("canonicalizacao igual aos exemplos da RFC 6376 (3.4.5)", () => {
  assert.equal(campoCanonico({ nome: "a", bruto: "A: X" }, "relaxed"), "a:X");
  assert.equal(campoCanonico({ nome: "b", bruto: "B : Y\t\r\n\tZ  " }, "relaxed"), "b:Y Z");
  assert.equal(corpoCanonico(" C \r\nD \t E\r\n\r\n\r\n", "relaxed"), " C\r\nD E\r\n");
  assert.equal(corpoCanonico(" C \r\nD \t E\r\n\r\n\r\n", "simple"), " C \r\nD \t E\r\n");
  assert.equal(corpoCanonico("", "simple"), "\r\n"); assert.equal(corpoCanonico("", "relaxed"), "");
});

test("e-mail assinado pelo dominio do remetente entra; qualquer mexida derruba", async () => {
  const bom = email(), r = await conferirDkim(b(bom), dns());
  assert.deepEqual([r.ok, r.dominio, r.de, r.para], [true, "exemplo.test", "dono@exemplo.test", [CAIXA_TECNOLOGIA]]);
  assert.equal((await conferirDkim(b(bom), dns())).assinatura, r.assinatura, "o mesmo e-mail tem sempre a mesma marca");
  assert.equal((await conferirDkim(b(bom.replaceAll("\r\n", "\n")), dns())).ok, true, "quebra de linha simples");
  const falha = async (m: string, d = dns()) => { const x = await conferirDkim(b(m), d); assert.equal(x.ok, false); return x.motivo; };
  assert.match((await falha(bom.replace("mudar", "apagar")))!, /conteúdo alterado/);
  assert.match((await falha(bom.replace("Painel  maior", "Outro assunto")))!, /não confere/);
  assert.match((await falha(bom.replace(`To: ${CAIXA_TECNOLOGIA}`, "To: outro@exemplo.test")))!, /não confere/);
  assert.match((await falha(bom, dns({})))!, /não confere/);
  assert.match((await falha(bom.replace(/DKIM-Signature:[\s\S]*?\r\n(?=From)/, "")))!, /sem assinatura/);
  assert.match((await falha(bom.replace("\r\nFrom:", "\r\nFrom: Dono <dono@exemplo.test>\r\nFrom:")))!, /fora do padrão/, "dois remetentes");
});

test("assinatura de outro dominio, parcial, vencida ou sem o destinatario nao vale", async () => {
  const m = async (o: object) => (await conferirDkim(b(email(o)), async () => [TXT])).motivo ?? "ok";
  assert.match(await m({ d: "golpe.test" }), /sem assinatura/, "assinado por outro dominio");
  assert.match(await m({ d: "plo.test", de: "x@exemplo.test" }), /sem assinatura/, "pedaco do nome nao conta");
  assert.equal(await m({ de: "x@mail.exemplo.test" }), "ok", "subdominio do mesmo dono");
  assert.match(await m({ extra: " l=5;" }), /não aceito/);
  assert.match(await m({ s: "cf2024-1" }), /sem assinatura/, "assinatura do repasse da Cloudflare nao prova o autor");
  assert.match(await m({ extra: " x=1000;" }), /vencida/);
  assert.match(await m({ h: "from:subject" }), /sem assinatura/);
  assert.match(await m({ para: "x".repeat(250_000) }), /grande demais/);
});

test("corpo hostil nao trava a conferencia", async () => {
  const t = Date.now();
  await conferirDkim(b(email({ corpo: `${" ".repeat(3_000_000)}x\r\n` })), dns());
  assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
});

test("quem entra: so a VOICE e so o que foi enviado para a caixa", () => {
  const c = { ok: true, de: "dono@exemplo.test", para: [CAIXA_TECNOLOGIA] }, voice = [null, "Dono@exemplo.test"];
  assert.equal(podeEntrar(c, voice), null);
  assert.match(podeEntrar({ ...c, de: "outro@exemplo.test" }, voice)!, /não é da VOICE/);
  assert.match(podeEntrar({ ...c, para: ["cliente@exemplo.test"] }, voice)!, /não foi enviado/);
  assert.match(podeEntrar({ ok: false, motivo: "x" }, voice)!, /x/);
  assert.match(podeEntrar(c, [null, undefined])!, /não é da VOICE/);
});

test("aviso do VEOS x mensagem escrita; texto do HTML; nome de anexo sem caminho", () => {
  assert.equal(tipoDoCorreio("VEOS-FUNCAO-NOVA DEM-00001: x"), "aviso"); assert.equal(tipoDoCorreio("Mudar a tela"), "mensagem");
  assert.equal(textoDoHtml("<style>p{}</style><p>Oi&nbsp;&amp; tchau</p><div>linha<br>outra</div>"), "Oi & tchau\nlinha\noutra");
  assert.equal(nomeDeArquivo("../../a.txt", 0), ".._.._a.txt"); assert.equal(nomeDeArquivo("", 2), "anexo-3");
});
