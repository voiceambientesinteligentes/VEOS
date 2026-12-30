// O QUE A IA JA FEZ PARA A PESSOA (sem banco: testavel no Node). "Aonde foi parar o aluguel que eu lancei?" ficava sem resposta:
// a trilha de cada resposta (ia_execucoes.passos) guarda o que foi gravado, mas ninguem a lia. Aqui ela vira uma lista simples,
// com o pedido, o que foi gravado, o id (para corrigir ou desfazer) e a tela onde conferir.
// deno-lint-ignore-file no-explicit-any
import { ESCREVE, normalizar } from "./assuntos.ts";
import { semContato } from "./texto.ts";

const FIXAS = "Financeiro → Contas fixas", PAGAR = "Operação → Contas a pagar", AGENDA = "Hoje → Agenda", TAREFAS = "Hoje → Alertas e tarefas", FUNIL = "Vender → Funil", CASAS = "Operação → Instalações", CADASTRO = "Vender → Clientes";
/** Em que tela a pessoa confere o que cada ferramenta gravou. */
export const ONDE_VER: Record<string, string> = {
  criar_conta_recorrente: FIXAS, atualizar_conta_recorrente: FIXAS, criar_conta_a_pagar: PAGAR, cancelar_conta_a_pagar: PAGAR, excluir_conta_recorrente: FIXAS, lancar_avulso: "Operação → Contas a pagar ou Recebimentos", cancelar_conta_a_receber: "Operação → Recebimentos", ligar_recebimento: "Operação → Recebimentos", cancelar_orcamento: "Vender → Orçamentos",
  criar_evento: AGENDA, remarcar_evento: AGENDA, agendar_visita: AGENDA, criar_atividade: FUNIL, atualizar_atividade: FUNIL, criar_lead: FUNIL, criar_negocio: FUNIL,
  criar_tarefa: TAREFAS, concluir_tarefa: TAREFAS, preparar_email: "Hoje → Mensagens a enviar", rascunho_mensagem: "Hoje → Mensagens a enviar", email_conta_alexa: "Hoje → E-mails dos clientes",
  criar_cliente: CADASTRO, atualizar_cliente: CADASTRO, guardar_cadastro_cliente: CADASTRO, onboarding_cliente: CADASTRO, criar_orcamento_rascunho: "Vender → Orçamentos", guardar_mercado: "Vender → Prospecção",
  preparar_instalacao: CASAS, atualizar_instalacao: CASAS, guardar_backup_alexa: CASAS, arrumar_aparelhos: CASAS, preparar_migracao_alexa: CASAS, solicitar_protocolo: CASAS, criar_fornecedor: "Operação → Fornecedores", criar_contrato_suporte: "Operação → Contratos de suporte",
  criar_cadastro: "Empresa → Cadastros internos", registrar_ideia_ou_proposta: "Biblioteca", criar_demanda: "Órbita → o setor que recebeu", pedir_funcao_nova: "Órbita → Tecnologia",
};
const SETOR: Record<string, string> = { direcao: "Direção", financas: "Financeiro", vendas: "Comercial", marketing: "Marketing", operacoes: "Operações", tecnologia: "Tecnologia", posvenda: "Pós-venda", pessoas: "Pessoas", secretaria: "Secretaria" };
export const ondeVer = (ferramenta: string, args: any = {}) => ONDE_VER[ferramenta] ?? (["criar_registro", "atualizar_registro"].includes(ferramenta) ? `Órbita → ${SETOR[args?.setor] ?? "o setor do registro"} (registro solto: não entra na agenda nem nas contas)` : null);

const SP = { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" } as const;
type Pergunta = { pergunta: string; criada_em: string; execucoes?: { passos?: any[] }[] };
/** Do mais novo para o mais antigo. busca = palavras do que foi pedido ou gravado ("aluguel", "reuniao Silva"). */
export function listarFeitos(perguntas: Pergunta[], { busca = "", limite = 25 } = {}) {
  const b = normalizar(busca).split(" ").filter((p) => p.length > 2);
  const todos = perguntas.flatMap((p) => (p.execucoes ?? []).flatMap((e) => e.passos ?? []).filter((s) => s?.ok && ESCREVE.test(String(s.ferramenta))).map((s) => ({ p, s })));
  const achados = todos.filter(({ p, s }) => { const t = normalizar(`${p.pergunta} ${String(s.ferramenta).replace(/_/g, " ")} ${JSON.stringify(s.argumentos ?? {})}`); return b.every((x) => t.includes(x)); });
  return { total: achados.length, feitos: achados.slice(0, limite).map(({ p, s }) => ({
    quando: new Date(p.criada_em).toLocaleString("pt-BR", SP), pedido: semContato(p.pergunta).slice(0, 220), feito: s.ferramenta, dados: s.argumentos ?? {},
    ...(s.resultado?.codigo ? { codigo: s.resultado.codigo } : {}), ...(s.resultado?.id ? { id: s.resultado.id } : {}), ...(ondeVer(s.ferramenta, s.argumentos) ? { onde_ver: ondeVer(s.ferramenta, s.argumentos) } : {}),
  })) };
}
