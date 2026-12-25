// Painel executivo de 12 meses, de um ano ou de um intervalo: a mesma leitura para a tela, o MCP e a IA do painel.
// Contas no banco (painel_periodo, migracao 20261225100000); totais, comparacao e lacunas em dominio/painel.js.
// deno-lint-ignore-file no-explicit-any
import { HttpError, servico } from "./banco.ts";
import { lerPeriodo, resumoPeriodo, umAnoAntes } from "./dominio/painel.js";

const hojeSP = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const rpc = (de: string, ate: string) => servico("/rest/v1/rpc/painel_periodo", { method: "POST", body: JSON.stringify({ p_de: de, p_ate: ate }) });

export async function painelDoPeriodo(pedido: { ano?: unknown; de?: unknown; ate?: unknown } = {}): Promise<any> {
  const hoje = hojeSP();
  let periodo: any;
  try { periodo = (lerPeriodo as any)(pedido, hoje); } catch (e) { throw new HttpError(400, (e as Error).message); }
  if (!periodo) {
    const [a, m] = hoje.split("-").map(Number);
    periodo = { de: new Date(Date.UTC(a, m - 12, 1)).toISOString().slice(0, 10), ate: hoje, rotulo: "Últimos 12 meses", ano: null };
  }
  const antes = umAnoAntes(periodo);
  const [p, anterior] = await Promise.all([rpc(periodo.de, periodo.ate), rpc(antes.de, antes.ate)]);
  return { periodo: { ...periodo, hoje }, resumo: resumoPeriodo(p, anterior), ...p };
}
