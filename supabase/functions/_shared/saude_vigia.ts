// Vigia da SAUDE do proprio VEOS (setor Tecnologia, alertas SAUDE_*): o sistema olha para si mesmo e avisa o CIO.
import { servico } from "./banco.ts";
import { sincronizarAlertas } from "./fluxo_vigia.ts";
import { avaliarSaude } from "./saude_regras.ts";
import { idsTeste } from "./teste.ts";

const FONTE = "Registros internos do VEOS (execuções da IA, perguntas aos diretores, sincronização do Zoho)";

export async function vigiarSaude(agora = Date.now()) {
  const desde = new Date(agora - 24 * 3600_000).toISOString();
  const [iaTodas, pendentes, zohoSync, testes] = await Promise.all([
    servico(`/rest/v1/ia_execucoes?em=gte.${desde}&select=ok,provedor,em,pergunta:perguntas_diretores(autor)&limit=2000`),
    servico("/rest/v1/perguntas_diretores?estado=eq.pendente&select=id,criada_em,autor&limit=200"),
    // Zoho desligado (integracao removida): sem alerta de sincronizacao
    servico("/rest/v1/integracoes?id=eq.zoho&select=id").then((c: unknown[]) => c.length ? servico("/rest/v1/zoho_sync?select=produto,modulo,estado,erro,ultima_execucao_em&limit=100") : []),
    idsTeste(),
  ]);
  // pergunta de robo de teste nao vira alerta para quem usa de verdade
  const iaExecucoes = iaTodas.filter((x: { pergunta?: { autor: string } | null }) => !testes.includes(x.pergunta?.autor ?? "")), perguntasPendentes = pendentes.filter((x: { autor: string }) => !testes.includes(x.autor));
  const alertas = avaliarSaude({ agora, iaExecucoes, perguntasPendentes, zohoSync });
  const hoje = new Date(agora).toISOString().slice(0, 10);
  // deno-lint-ignore no-explicit-any
  const alvos = new Map<string, any>();
  for (const a of alertas) {
    alvos.set(a.chave, { chave: a.chave, setor: "tecnologia", sentinela: a.chave, severidade: a.severidade, titulo: a.titulo, mensagem: a.mensagem, fonte: FONTE, notificar: ["CIO"], rascunhos: [],
      tarefas: [{ titulo: a.tarefa, papel: "CIO", prazo: hoje }] });
  }
  return sincronizarAlertas("SAUDE_", alvos, agora);
}
