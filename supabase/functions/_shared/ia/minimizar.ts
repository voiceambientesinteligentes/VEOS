// MINIMIZACAO DE DADOS antes de qualquer chamada a provedor de IA (docs/MINIMIZACAO_DE_DADOS_IA.md). Funcao PURA, sem rede.
// Troca identificadores pessoais por marcas e remove campos que nunca devem sair. Conteudo externo/importado e DADO, nao instrucao.

const CAMPOS_OMITIDOS = /^(e-?mail|email|telefone|celular|whats(app)?|cpf|documento|rg|endereco|endereco_obra|contato_nome|contato|senha|password|token|chave|segredo|api_?key|cep)$/i;

const PADROES: [RegExp, string][] = [
  // os enderecos da propria VOICE (inclusive o que ela cria para a conta do cliente) nao sao dado pessoal: a IA precisa dize-los
  [/[A-Za-z0-9._%+-]+@(?!voiceambientesinteligentes\.com(?![\w-]|\.\w))[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gi, "[e-mail]"],
  [/\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}(\.[A-Za-z0-9_-]{5,})?/g, "[segredo]"], // JWT
  [/\bsk-[A-Za-z0-9_-]{16,}/g, "[segredo]"],
  [/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, "[CPF]"],
  [/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, "[CNPJ]"],
  [/(?<!\d)(?:\+?55[\s.-]?)?\(?\d{2}\)?[\s.-]?(?:9[\s.-]?)?\d{4}[\s.-]?\d{4}(?!\d)/g, "[telefone]"],
  [/(?<!\d)9[\s.]?\d{4}-\d{4}(?!\d)/g, "[telefone]"], // celular sem o DDD
  [/(?<!\d)\d{11}(?!\d)/g, "[documento]"],
];

/** O valor inteiro e um endereco da propria VOICE (a conta que ela criou para a casa do cliente). */
export const enderecoDaVoice = (v: unknown): boolean => typeof v === "string" && /^\s*[^\s@]+@voiceambientesinteligentes\.com\s*$/i.test(v);

export function minimizarTexto(t: string): string {
  let s = t;
  for (const [re, troca] of PADROES) s = s.replace(re, troca);
  return s;
}

/** Percorre objetos/listas: omite campos pessoais e mascara identificadores dentro de textos. Profundidade e tamanho limitados. */
export function minimizar(v: unknown, profundidade = 0): unknown {
  if (profundidade > 8) return "[profundidade limitada]";
  if (typeof v === "string") return minimizarTexto(v);
  if (Array.isArray(v)) return v.slice(0, 200).map((x) => minimizar(x, profundidade + 1));
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) o[k] = CAMPOS_OMITIDOS.test(k) && !enderecoDaVoice(x) ? "[omitido]" : minimizar(x, profundidade + 1);
    return o;
  }
  return v;
}
