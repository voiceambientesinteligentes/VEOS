// Baixa de titulo (parcela a receber ou conta a pagar) com valor diferente do titulo: pergunta o modo
// (quitar com desconto/juros ou baixa parcial, em que o saldo vira um titulo novo) e o motivo, que vai
// para o historico. O servidor confere tudo de novo; aqui so evita ida e volta.
import { diferencaDaBaixa, modoDaResposta } from "../domain/compras.js";
import { hojeSP } from "../domain/dia.js";
import { formatBRL } from "../domain/format.js";

const brl = (v) => formatBRL(String(Number(v).toFixed(2)));

/** Pede data e valor da baixa. Devolve {data, valor, modo?, motivo?} ou null se a pessoa desistiu. */
export function perguntarBaixa({ devido, titulo = "parcela", rotulo = "recebimento", lerValor }) {
  const hoje = hojeSP();
  const data = prompt(`Data do ${rotulo} (AAAA-MM-DD):`, hoje);
  if (!data) return null;
  if (data > hoje) throw new Error(`A data do ${rotulo} não pode ser no futuro.`);
  const valor = lerValor(prompt(`Valor (R$):`, String(Number(devido).toFixed(2)).replace(".", ",")) ?? "");
  if (valor === null || valor === undefined || valor === "") throw new Error("Valor inválido.");
  const dif = diferencaDaBaixa(valor, devido);
  if (dif === "igual") return { data, valor };
  const resposta = dif === "menor"
    ? prompt(`${brl(valor)} é menor que ${brl(devido)}.\nDigite P para baixa PARCIAL (o saldo de ${brl(Number(devido) - Number(valor))} vira nova ${titulo}, mesmo vencimento)\nou Q para QUITAR a ${titulo} com desconto.`, "P")
    : (confirm(`${brl(valor)} é maior que ${brl(devido)} (juros ou multa). Quitar a ${titulo} com esse valor?`) ? "Q" : null);
  const modo = modoDaResposta(resposta, dif);
  if (!modo) return null;
  // valor diferente e permitido (decisao do Fernando em 23/12/2026); o motivo e opcional e o aviso aparece depois da baixa
  const motivo = prompt("Valor diferente do título: a baixa será feita e ficará o aviso no histórico. Motivo da diferença (opcional):");
  if (motivo === null) return null;
  return { data, valor, modo, ...(motivo.trim() ? { motivo: motivo.trim() } : {}) };
}

/** Pede o motivo do estorno (obrigatorio). null se desistiu. */
export function perguntarEstorno(oque) {
  if (!confirm(`Estornar ${oque}? O título volta a ficar em aberto, a conciliação com o extrato ligada a ele é desfeita e tudo fica no histórico.`)) return null;
  const motivo = prompt("Motivo do estorno:");
  if (!motivo || !motivo.trim()) throw new Error("Informe o motivo do estorno.");
  return motivo.trim();
}
