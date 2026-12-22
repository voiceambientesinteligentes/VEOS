import postgres from "npm:postgres@3.4.8";

const db = postgres(Deno.env.get("SUPABASE_DB_URL")!, {max: 2, prepare: false, idle_timeout: 10});
const origens = new Set(["https://crm.voiceambientesinteligentes.com", "https://voiceambientesinteligentes.github.io"]);
const encoder = new TextEncoder();
const falha = (status: number, erro: string) => Response.json({erro}, {status});

async function atender(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const rota = url.pathname.split("/").pop();
  if (req.method === "OPTIONS") return new Response(null, {status: 204});
  if (!["GET", "POST"].includes(req.method)) return falha(405, "Método inválido.");
  if (Number(req.headers.get("content-length") || 0) > 32 * 1024 * 1024) return falha(413, "Arquivo muito grande.");
  if (rota === "entrar" && req.method === "POST") {
    const bruto = await req.text();
    if (bruto.length > 4096) return falha(400, "Formulário inválido.");
    const {login, senha} = JSON.parse(bruto);
    if (typeof login !== "string" || typeof senha !== "string" || senha.length > 256) return falha(401, "Credenciais inválidas.");
    const [conta] = await db.begin(async tx => {
      await tx`set local role veos_crm_api`;
      return await tx`update veos_crm_web.estado set
        tentativas=case when janela < now()-interval '1 minute' then 1 else tentativas+1 end,
        janela=case when janela < now()-interval '1 minute' then now() else janela end
        where unico and (tentativas < 15 or janela < now()-interval '1 minute') returning sal,verificador`;
    });
    if (!conta) return falha(429, "Aguarde um minuto antes de tentar novamente.");
    const chave = await crypto.subtle.importKey("raw", encoder.encode(senha), "PBKDF2", false, ["deriveBits"]);
    const resultado = new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2", salt:conta.sal, iterations:600000, hash:"SHA-256"}, chave, 256));
    let diferenca = 0;
    for (let i=0; i<resultado.length; i++) diferenca |= resultado[i] ^ conta.verificador[i];
    if (diferenca || login.trim().toLowerCase() !== "voice") return falha(401, "Usuário ou senha inválidos.");
    const token = crypto.randomUUID() + crypto.randomUUID();
    await db.begin(async tx => {
      await tx`set local role veos_crm_api`;
      await tx`delete from veos_crm_web.sessoes where expira <= now()`;
      await tx`insert into veos_crm_web.sessoes values(sha256(convert_to(${token},'UTF8')),now()+interval '8 hours')`;
    });
    return Response.json({token});
  }
  const token = req.headers.get("X-Veos-Crm-Session")?.match(/^([a-f0-9-]{72})$/i)?.[1];
  if (!token) return falha(401, "Entre no VEOS CRM.");
  return await db.begin(async tx => {
    await tx`set local role veos_crm_api`;
    const sessao = await tx`select 1 from veos_crm_web.sessoes where resumo=sha256(convert_to(${token},'UTF8')) and expira>now()`;
    if (!sessao.length) return falha(401, "Sua sessão terminou.");
    if (rota === "sair" && req.method === "POST") {
      await tx`delete from veos_crm_web.sessoes where resumo=sha256(convert_to(${token},'UTF8'))`;
      return Response.json({ok:true});
    }
    if (rota === "aplicar" && req.method === "POST") {
      const {revisao, operacao, mudancas} = await req.json();
      if (!Number.isSafeInteger(revisao) || typeof operacao !== "string" || !Array.isArray(mudancas)) return falha(400, "Operação inválida.");
      const [r] = await tx`select veos_crm_web.aplicar(${revisao},${operacao}::uuid,${tx.json(mudancas)}) as revisao`;
      return Number(r.revisao) < 0 ? falha(409, "Outro acesso salvou alterações. Reabra o registro.") : Response.json({revisao:Number(r.revisao)});
    }
    if (req.method !== "GET") return falha(405, "Método inválido.");
    if (rota === "programa") return Response.json((await tx`select programa from veos_crm_web.estado`)[0].programa);
    if (rota === "base") return new Response((await tx`select base from veos_crm_web.estado`)[0].base);
    if (rota === "estado") return Response.json({revisao:Number((await tx`select revisao from veos_crm_web.estado`)[0].revisao)});
    if (rota === "delta") {
      const rev = Number(url.searchParams.get("apos"));
      if (!Number.isSafeInteger(rev) || rev < 0) return falha(400, "Revisão inválida.");
      return Response.json(await tx`select revisao,dados from veos_crm_web.alteracoes where revisao>${rev} order by revisao limit 1`);
    }
    if (rota === "anexo") {
      const id = Number(url.searchParams.get("id"));
      if (!Number.isSafeInteger(id) || id < 1) return falha(400,"Anexo inválido.");
      const [a] = await tx`select nome,conteudo from veos_crm.anexos where id=${id}`;
      return a ? new Response(a.conteudo, {headers:{"Content-Type":"application/octet-stream"}}) : falha(404,"Anexo ausente.");
    }
    return falha(404,"Recurso desconhecido.");
  });
}

Deno.serve(async req => {
  const origem = req.headers.get("Origin");
  if (origem && !origens.has(origem)) return falha(403, "Origem inválida.");
  let r;
  try { r = await atender(req); }
  catch (err) {
    console.error("veos-crm", err instanceof SyntaxError ? "JSON" : err?.code || err?.name || "falha");
    r = falha(err instanceof SyntaxError ? 400 : 500,"Não foi possível concluir a operação.");
  }
  if (origem) r.headers.set("Access-Control-Allow-Origin",origem);
  r.headers.set("Vary","Origin");
  r.headers.set("Access-Control-Allow-Headers","Authorization,apikey,X-Veos-Crm-Session,Content-Type");
  r.headers.set("Access-Control-Allow-Methods","GET,POST,OPTIONS");
  r.headers.set("Cache-Control","no-store");
  r.headers.set("X-Content-Type-Options","nosniff");
  return r;
});
