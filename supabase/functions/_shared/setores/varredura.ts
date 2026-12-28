// Varredura das sentinelas: le os registros TESTE, roda o motor por setor e sincroniza
// a tabela de alertas (novos, reativados, atualizados, resolvidos) e as tarefas geradas.
// Alerta dispensado pela direcao continua dispensado enquanto a condicao persistir.
import { servico } from "../banco.ts";
import { type Alerta, avaliarSetor, type Registro, type Setor } from "./motor.ts";

type Linha = { id: string; chave: string; estado: string; titulo: string; mensagem: string; registro_id?: string | null; resolvido_em?: string | null };

// dia de Brasilia (UTC-3): depois das 21h o UTC ja esta no dia seguinte (V18)
const dia = (t: number) => new Date(t - 3 * 3_600_000).toISOString().slice(0, 10);

/**
 * Alerta resolvido: as tarefas abertas que ele gerou (chave "<chave do alerta>:<i>:<dia>[:r<n>]") fecham juntas,
 * pelo sistema (sem concluida_por): "feita" quando a causa foi tratada; "cancelada" quando a causa sumiu porque o
 * registro foi cancelado, desligado ou descartado (V19 de 23/12/2026). Usado aqui e nas vigias proprias.
 */
export async function fecharTarefasDosAlertas(chaves: string[], agoraIso: string, estado: "feita" | "cancelada" = "feita") {
  // so caracteres seguros no filtro (chaves sao SENTINELA:uuid ou SENTINELA:codigo)
  const seguras = chaves.filter((c) => /^[A-Za-z0-9_:.\-]{1,200}$/.test(c));
  for (let i = 0; i < seguras.length; i += 40) {
    const ou = seguras.slice(i, i + 40).map((c) => `chave.like."${c}:*"`).join(",");
    await servico(`/rest/v1/tarefas?estado=eq.aberta&or=(${encodeURIComponent(ou)})`, {
      method: "PATCH", body: JSON.stringify({ estado, concluida_em: agoraIso }),
    });
  }
}

/** Estados finais em que a causa do alerta some sem ter sido tratada: a tarefa da regra fecha como cancelada. */
export const FINAIS_SEM_ENTREGA = new Set(["cancelada", "cancelado", "descartada", "descartado", "desligado", "desqualificado", "perdida", "recusada", "reprovada", "reprovado", "arquivado", "dispensado", "substituido", "inativo", "obsoleto"]);
/** Separa as chaves dos alertas que saem: tarefas feitas x canceladas (registro num final sem entrega). */
export function comoFechar(saindo: { chave: string; registro_id?: string | null }[], estadoDoRegistro: Map<string, string>) {
  const feitas: string[] = [], canceladas: string[] = [];
  for (const e of saindo) {
    // registro fora da leitura (limite) nao conta como apagado: so cancela com o estado conhecido
    const cancela = !!e.registro_id && FINAIS_SEM_ENTREGA.has(estadoDoRegistro.get(e.registro_id) ?? "");
    (cancela ? canceladas : feitas).push(e.chave);
  }
  return { feitas, canceladas };
}
/** Chave da tarefa da regra: na reativacao, o ciclo (quando o alerta foi resolvido) entra na chave e a tarefa nasce de novo. */
export const chaveDaTarefa = (alerta: string, i: number, diaIso: string, resolvidoEm?: string | null) =>
  `${alerta}:${i}:${diaIso}${resolvidoEm && !Number.isNaN(Date.parse(resolvidoEm)) ? `:r${Date.parse(resolvidoEm)}` : ""}`;

/** Alertas que deixam de valer: ativos e tambem os dispensados (se a condicao voltar, o alerta reativa e avisa de novo). */
export const paraResolver = <T extends { estado: string; chave: string }>(existentes: T[], valem: (chave: string) => boolean) =>
  existentes.filter((e) => (e.estado === "ativo" || e.estado === "dispensado") && !valem(e.chave));

/** Alertas com vigia propria (fluxo, Biblioteca, saude, caixa, pedidos as IAs, agentes): esta varredura nao mexe neles. Sem o prefixo
 *  aqui, ela fecha o alerta da outra vigia minutos depois (PED_ e SAUDE_ ate 28/12/2026). tests/ia/vigias.test.ts confere a lista. */
export const VIGIAS_PROPRIAS = ["FLX_", "BIB_", "SIS_", "SAUDE_", "CAIXA_", "PED_", "agente_"];

export async function varrer(catalogo: Setor[], setores: string[] | null, origem: string, agora = Date.now()) {
  const inicio = Date.now();
  const alvo = catalogo.filter((s) => !setores || setores.includes(s.id));
  const ids = alvo.map((s) => s.id);
  if (!ids.length) return { novos: 0, resolvidos: 0, ativos: 0 };
  const lista = ids.join(",");
  const [registros, existentes]: [Registro[], (Linha & { setor_id: string })[]] = await Promise.all([
    servico(`/rest/v1/registros?setor_id=in.(${lista})&select=id,setor_id,tipo,titulo,estado,responsavel,prazo,valor::text,criado_em,atualizado_em,dados&limit=5000`),
    servico(`/rest/v1/alertas?setor_id=in.(${lista})&and=(${VIGIAS_PROPRIAS.map((p) => `sentinela.not.like.${p}*`).join(",")})&select=id,chave,estado,titulo,mensagem,setor_id,registro_id,resolvido_em&limit=5000`),
  ]);

  const desejados = new Map<string, Alerta>();
  for (const s of alvo) {
    const doSetor = registros.filter((r) => (r as unknown as { setor_id: string }).setor_id === s.id);
    for (const a of avaliarSetor(s, doSetor, agora)) desejados.set(a.chave, a);
  }
  const porChave = new Map(existentes.map((e) => [e.chave, e]));

  const inserir: Record<string, unknown>[] = [];
  const reativar: [Linha, Alerta][] = [];
  const atualizar: [Linha, Alerta][] = [];
  const tarefas: Record<string, unknown>[] = [];
  // reativado no mesmo dia: a chave leva o ciclo (resolvido_em), senao a tarefa ja fechada bloquearia a nova
  const tarefasDe = (a: Alerta, resolvidoEm?: string | null) =>
    a.tarefas.forEach((t, i) => tarefas.push({
      setor_id: a.setor, titulo: t.titulo.slice(0, 240), papel: t.papel, prazo: t.prazo, origem: a.sentinela,
      registro_id: a.registro_id, chave: chaveDaTarefa(a.chave, i, dia(agora), resolvidoEm),
    }));
  const linha = (a: Alerta) => ({
    chave: a.chave, setor_id: a.setor, sentinela: a.sentinela, severidade: a.severidade, titulo: a.titulo.slice(0, 300),
    mensagem: a.mensagem.slice(0, 2000), fonte: a.fonte, registro_id: a.registro_id, rascunhos: a.rascunhos, notificar: a.notificar,
  });

  for (const a of desejados.values()) {
    const e = porChave.get(a.chave);
    if (!e) { inserir.push(linha(a)); tarefasDe(a); }
    else if (e.estado === "resolvido") { reativar.push([e, a]); tarefasDe(a, e.resolvido_em); }
    else if (e.estado === "ativo" && (e.titulo !== a.titulo || e.mensagem !== a.mensagem)) atualizar.push([e, a]);
  }
  const saindo = paraResolver(existentes, (k) => desejados.has(k));
  const resolver = saindo.map((e) => e.id);

  const agoraIso = new Date(agora).toISOString();
  if (inserir.length) {
    await servico("/rest/v1/alertas?on_conflict=chave", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify(inserir) });
  }
  for (const [e, a] of [...reativar, ...atualizar]) {
    await servico(`/rest/v1/alertas?id=eq.${e.id}`, {
      method: "PATCH",
      body: JSON.stringify({ ...linha(a), estado: "ativo", atualizado_em: agoraIso, resolvido_em: null }),
    });
  }
  if (resolver.length) {
    await servico(`/rest/v1/alertas?id=in.(${resolver.join(",")})`, {
      method: "PATCH", body: JSON.stringify({ estado: "resolvido", resolvido_em: agoraIso, atualizado_em: agoraIso }),
    });
    const estadoDoRegistro = new Map(registros.map((r) => [r.id, r.estado]));
    const { feitas, canceladas } = comoFechar(saindo, estadoDoRegistro);
    await fecharTarefasDosAlertas(feitas, agoraIso);
    await fecharTarefasDosAlertas(canceladas, agoraIso, "cancelada");
  }
  if (tarefas.length) {
    await servico("/rest/v1/tarefas?on_conflict=chave", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify(tarefas) });
  }
  const resumo = { novos: inserir.length + reativar.length, resolvidos: resolver.length, ativos: [...desejados.keys()].filter((k) => porChave.get(k)?.estado !== "dispensado").length };
  await servico("/rest/v1/varreduras", {
    method: "POST",
    body: JSON.stringify({ origem, alertas_ativos: resumo.ativos, novos: resumo.novos, resolvidos: resumo.resolvidos, ms: Date.now() - inicio }),
  });
  return resumo;
}
