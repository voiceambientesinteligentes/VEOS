// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/lancamentos.js - nao editar a mao.
// LANCAMENTO AVULSO (30/12/2026, pedido do Fernando): despesa ou receita sem orcamento, para registrar o que ja estava em andamento.
// As parcelas saem daqui, iguais na tela (ui/avulso.js) e na conversa (contas_fluxos.js). Sem DOM.
import { numeroDigitado } from "./compras.js";

const centavos = (v) => Math.round(Number(v) * 100);
/** Mesma data n meses depois; no mes mais curto, o ultimo dia (31/01 -> 28/02 -> 31/03). */
export function somarMeses(iso, n) {
  const [a, m, d] = iso.split("-").map(Number), fim = new Date(Date.UTC(a, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + n, Math.min(d, fim))).toISOString().slice(0, 10);
}
const somarDias = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * valor = de cada parcela OU total = dividido por elas (os centavos que sobram vao na ultima). cada = "mes" | "30dias".
 * jaBaixado: as que ja venceram ficam pagas ou recebidas no proprio vencimento; as futuras seguem em aberto.
 */
export function montarParcelas({ valor, total, vencimento, vezes = 1, cada = "mes", jaBaixado = false, hoje }) {
  const n = Number(vezes) || 1, data = String(vencimento ?? "").trim();
  if (!Number.isInteger(n) || n < 1 || n > 120) throw new Error("quantidade de parcelas: de 1 a 120");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(Date.parse(`${data}T12:00:00Z`))) throw new Error("data inválida");
  const temTotal = total !== undefined && total !== null && total !== "", v = Number(numeroDigitado(temTotal ? total : valor));
  if (!Number.isFinite(v) || v <= 0) throw new Error("digite um valor maior que zero, por exemplo 8.200,00");
  if (jaBaixado && data > hoje) throw new Error("o que já foi pago ou recebido não pode ter data no futuro");
  const c = centavos(v), base = temTotal ? Math.floor(c / n) : c;
  if (base < 1) throw new Error("o valor é pequeno demais para essa quantidade de parcelas");
  return Array.from({ length: n }, (_, i) => {
    const venc = cada === "30dias" ? somarDias(data, i * 30) : somarMeses(data, i);
    return { vencimento: venc, valor: ((temTotal && i === n - 1 ? c - base * (n - 1) : base) / 100).toFixed(2), ...(jaBaixado && venc <= hoje ? { baixa_em: venc } : {}) };
  });
}

/** O tipo dito na conversa -> categoria do plano de contas. */
export const TIPOS_AVULSO = {
  despesa: { equipamento_ou_material: "3.1", frete: "3.2", servico_terceiro: "3.3", imposto: "2.1", salarios: "4.1", aluguel: "4.2", contador: "4.3", sistemas: "4.4", telefone_internet: "4.5", veiculo: "4.6", marketing: "4.7", escritorio: "4.8", retirada_do_socio: "5.1", emprestimo: "6.2", aplicacao_ou_cota: "7.4", outro: "4.9" },
  receita: { cliente: "1.1", venda_de_equipamento: "1.2", servico: "1.3", suporte: "1.4", outro: "1.9" },
};
/** Sugestoes de centro de custo; a pessoa pode escrever outro (uma obra, um cliente). */
export const SETORES_CENTRO = ["Administrativo", "Comercial", "Marketing", "Operação", "Tecnologia", "Pós-venda", "Pessoal do sócio"];
