// Licoes APROVADAS pelo Fernando para cada diretor (tabela licoes_agentes). Entram no prompt dos pareceres
// automaticos e das respostas do site como instrucao do dono. So o dono aprova; o agente nao edita as proprias regras.
import { servico } from "../banco.ts";

export async function licoesDoSetor(setor: string): Promise<string> {
  try {
    const xs: { texto: string }[] = await servico(`/rest/v1/licoes_agentes?setor_id=eq.${encodeURIComponent(setor)}&estado=eq.aprovada&select=texto&order=decidido_em.desc&limit=10`);
    if (!xs.length) return "";
    return `\n\nLIÇÕES APROVADAS PELO FUNDADOR PARA O SEU SETOR (valem como instrução; vieram de retornos dele sobre pareceres anteriores):\n${xs.map((x) => `- ${x.texto}`).join("\n")}`;
  } catch (e) {
    console.error("licoes do setor", e);
    return "";
  }
}
