// LEMBRETE DAS ATIVIDADES DO FUNIL (CSO-05): roda na varredura de 10 minutos (funcao "saude").
// Atividade agendada cujo lembrete chegou (com folga de 9 min, para o aviso nao chegar atrasado por causa do intervalo da varredura)
// vira TAREFA do responsavel (aparece em Hoje e no Radar) e AVISO no navegador (Web Push), uma vez so.
// Robos de teste: o lembrete e marcado, mas nao gera tarefa nem aviso real.
// deno-lint-ignore-file no-explicit-any
import { servico } from "./banco.ts";
import { enviarPush } from "./push.ts";
import { avisoDoLembrete, diaSP } from "./dominio/funil.js";

const FOLGA_MS = 9 * 60_000;

export async function vigiarLembretes(agora = Date.now()) {
  const limite = new Date(agora + FOLGA_MS).toISOString();
  const ontem = new Date(agora - 86_400_000).toISOString();
  const vencidos: any[] = await servico(`/rest/v1/atividades_comerciais?estado=eq.agendada&lembrete_enviado_em=is.null&lembrete_em=lte.${encodeURIComponent(limite)}&quando=gt.${encodeURIComponent(ontem)}&select=id,registro_id,cliente_id,tipo,titulo,quando,responsavel,criado_por,lembrete_em&order=lembrete_em&limit=100`);
  if (!vencidos.length) return { lembretes: 0 };
  // marca antes de avisar: nunca avisa duas vezes, mesmo se o envio falhar
  const marcadoEm = new Date(agora).toISOString();
  await servico(`/rest/v1/atividades_comerciais?id=in.(${vencidos.map((a) => a.id).join(",")})&lembrete_enviado_em=is.null`, { method: "PATCH", body: JSON.stringify({ lembrete_enviado_em: marcadoEm }) });
  // lista de robos SEM cache (um robo recem-criado ainda nao estaria no cache de 5 min); se falhar, nao gera tarefa nem aviso
  const r = await servico("/rest/v1/rpc/usuarios_teste", { method: "POST", body: "{}" }).catch(() => null);
  if (!Array.isArray(r)) return { lembretes: vencidos.length, erro: "classificador de robos indisponivel: lembretes marcados sem tarefa" };
  const testes = r.map((x: any) => (typeof x === "string" ? x : x?.usuarios_teste)).filter(Boolean) as string[];
  const reais = vencidos.filter((a) => !testes.includes(a.criado_por));
  // nome do lead/negocio ou do cliente para o texto do aviso
  const regIds = [...new Set(reais.map((a) => a.registro_id).filter(Boolean))];
  const cliIds = [...new Set(reais.map((a) => a.cliente_id).filter(Boolean))];
  const [regs, clis] = await Promise.all([
    regIds.length ? servico(`/rest/v1/registros?id=in.(${regIds.join(",")})&select=id,titulo`) : [],
    cliIds.length ? servico(`/rest/v1/clientes?id=in.(${cliIds.join(",")})&select=id,nome`) : [],
  ]);
  const nomeReg = new Map((regs as any[]).map((r) => [r.id, r.titulo]));
  const nomeCli = new Map((clis as any[]).map((c) => [c.id, c.nome]));
  const tarefas = reais.map((a) => {
    const t = avisoDoLembrete(a, nomeReg.get(a.registro_id) ?? nomeCli.get(a.cliente_id) ?? "");
    return { setor_id: "vendas", titulo: t.titulo, papel: null, prazo: diaSP(a.quando), origem: "atividade", responsavel: a.responsavel ?? a.criado_por, registro_id: a.registro_id ?? null, chave: `atividade:${a.id}:${a.lembrete_em}` };
  });
  if (tarefas.length) await servico("/rest/v1/tarefas?on_conflict=chave", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify(tarefas) });
  await servico("/rest/v1/atividades_comerciais_historico", { method: "POST", body: JSON.stringify(vencidos.map((a) => ({ atividade_id: a.id, acao: "lembrete", antes: null, depois: { lembrete_enviado_em: marcadoEm, tarefa: !testes.includes(a.criado_por) }, usuario: null }))) });
  // aviso no navegador de quem e o responsavel
  let enviados = 0;
  const donos = [...new Set(reais.map((a) => a.responsavel ?? a.criado_por))];
  if (donos.length) {
    const inscricoes: any[] = await servico(`/rest/v1/push_inscricoes?user_id=in.(${donos.join(",")})&select=id,user_id,endpoint,p256dh,auth,falhas&limit=500`);
    for (const a of reais) {
      const t = avisoDoLembrete(a, nomeReg.get(a.registro_id) ?? nomeCli.get(a.cliente_id) ?? "");
      for (const i of inscricoes.filter((x) => x.user_id === (a.responsavel ?? a.criado_por))) {
        if ((await enviarPush(i, { titulo: `VEOS · ${t.titulo}`.slice(0, 120), corpo: t.corpo, href: `#/funil?aba=agenda&atividade=${a.id}`, tag: `atividade-${a.id}` })) === "ok") enviados++;
      }
    }
  }
  return { lembretes: vencidos.length, reais: reais.length, tarefas: tarefas.length, push: enviados };
}
