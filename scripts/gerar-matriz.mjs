// Gera docs/MATRIZ_ACOMPANHAMENTO.md a partir do painel de pendencias (apps/web/js/data/pendencias_projeto.js)
// cruzado com o mapa de reconciliacao abaixo. Node puro, sem dependencias. NAO altera o painel.
// Uso: node scripts/gerar-matriz.mjs            (grava a matriz)
//      node scripts/gerar-matriz.mjs --stdout   (so imprime o resumo)
//
// Regras de honestidade (Lote D, 21/12/2026):
//  - VALIDADO so existe com evidencia demonstrada no ambiente. "feito" no painel, sem evidencia de teste
//    reexecutada e conferida, vira IMPLEMENTADO. Hoje nenhum topico tem VALIDADO neste mapa.
//  - Fluxos congelados (secao 5 da auditoria: produtos, clientes/parceiros, prospeccao, orcamentos, pedidos,
//    contratos, compras, estoque, obras, financeiro operacional, pos-venda/suporte) recebem ADIADO-SEÇÃO-5;
//    a situacao de base fica entre parenteses.
//  - Pendencia do SOFTWARE (quem constroi e o Claude) fica separada da pendencia OPERACIONAL da VOICE (a
//    empresa decide, faz ou fornece dados). Ao reabrir um item adiado, so Fernando pode faze-lo.
import { cabecalhoDe } from "./lib/cabecalho.mjs";
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const { DIRETORES } = await import(pathToFileURL(join(RAIZ, "apps/web/js/data/pendencias_projeto.js")).href);

let sha = "?";
try { sha = execSync("git rev-parse --short HEAD", { cwd: RAIZ, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { /* sem git */ }

// ---------------------------------------------------------------------------------------------------------
// Mapa de reconciliacao, por ID original. Campos (todos opcionais, o padrao sai das regras abaixo):
//   est: estado base (IMPLEMENTADO | PENDENTE | AGUARDANDO TESTE | DECISÃO DA VOICE | BLOQUEADO)
//   nat: S = software (Claude constroi) | O = operacional da VOICE | M = mista
//   ad : true = fluxo congelado (ADIADO-SEÇÃO-5)
//   dup: relacao com outro ID (duplicata, sobreposicao, supera)
//   ev : evidencia encontrada (arquivo/migracao/teste) alem da fonte do painel
//   dep: dependencia  |  prox: proxima acao (substitui o 1o passo do painel)  |  nota: divergencia
// ---------------------------------------------------------------------------------------------------------
const AD = true;
const MAPA = {
  // ----- Financas
  "CFO-01": { ev: "supabase/functions/_shared/dominio; tests/regras (paridade TS x Python)" },
  "CFO-02": { ad: AD, dup: "sobrepoe CSO-04 e CSO-01 (orcamento)", ev: "ESTADO_ATUAL 07/10; ferramentas do CFO" },
  "CFO-03": { ad: AD, ev: "migracoes de caixa; tests/banco; tests/online/e2e_caixa.mjs (historico)" },
  "CFO-04": { ad: AD, ev: "compras, contas a pagar e RT: fluxo congelado", nota: "RT depende da decisao CSO-10 (BIB-0105)" },
  "CFO-05": { est: "DECISÃO DA VOICE", nat: "O", dep: "Contador (regime, anexo, aliquota 2026 e previsao 2027); BIB-0094", prox: "Pedir ao contador regime, anexo e aliquota efetiva e registrar no Formulario do CFO" },
  "CFO-06": { ad: AD, nat: "O", dup: "sobrepoe CFO-07 e CFO-08 (dados reais do financeiro)", nota: "0 contas bancarias cadastradas no painel; financeiro operacional congelado" },
  "CFO-07": { ad: AD, nat: "O" },
  "CFO-08": { ad: AD, nat: "O", dup: "sobrepoe CSO-15 (primeiro uso real)" },
  "CFO-09": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-03 (decidir propostas da Biblioteca)", dep: "BIB-0038 e BIB-0040 so apos resposta do contador (CFO-05)" },
  "CFO-10": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-04 (alcadas e precedencia de autoridade)", dep: "9 alcadas com autoridade indefinida na Biblioteca" },
  "CFO-11": { dep: "Acervo `04 - PADROES` do VOICE_360 nao encontrado neste computador (ver docs/VOICE_360_SITUACAO.md); evidencias congeladas", nota: "Nao verificavel nesta maquina" },
  "CFO-12": { est: "DECISÃO DA VOICE", nat: "O", dup: "sobrepoe CEO-05 (aprovar Plano da VOICE)", dep: "PL-049 e PL-050 do Plano da VOICE; a regua de cobranca e financeiro operacional (ADIADO-SEÇÃO-5)" },
  "CFO-13": { ad: AD, nat: "S", dup: "DUPLICATA de CXO-05 (mesma entrega: receita recorrente de contratos de suporte); manter este como mestre" },
  "CFO-14": { ad: AD, dep: "Emissor de NF pago; regra da casa: so ferramentas gratuitas" },
  "CFO-15": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-07 (estrutura da empresa)" },
  "CFO-16": { ad: AD, nat: "O", dup: "sobrepoe COO-03 (catalogo/produtos)", nota: "Preco de tabela de produto: fluxo de produtos/orcamentos congelado" },
  "CFO-17": { est: "DECISÃO DA VOICE", nat: "O", dep: "Valores ESTIMADOS afetam preco e condicao dos orcamentos; confirmar sem alterar fluxos" },
  "CFO-IA": { nat: "O", dep: "Fernando fornece custos e decisoes reais; o motor dos agentes e independente", prox: "Responder ao que o CFO-agente pede (Entrevista da empresa / Retorno dos diretores)" },
  // ----- Vendas
  "CSO-01": { ad: AD, dup: "sobrepoe CSO-04 e CFO-02 (orcamento/aprovacao comercial)" },
  "CSO-02": { ad: AD, ev: "funil e canais: prospeccao" },
  "CSO-03": { ad: AD, ev: "tela #/comercial; BIB-0101 a BIB-0110", nota: "Mistura prospeccao e pos-venda (congelados)" },
  "CSO-04": { ad: AD, ev: "ESTADO_ATUAL 04/11: 21 verificacoes na API real e banco 18/18 (historico)", dup: "sobrepoe CSO-01 e CFO-02" },
  "CSO-05": { ad: AD, est: "PENDENTE", dup: "agenda de atividades sobreposta a SEC-04", nota: "ESTADO_ATUAL P1-7 ja traz 'Levar ao funil' do CRM antigo (parcial); o painel diz so 'andamento'" },
  "CSO-06": { ad: AD, est: "PENDENTE", ev: "tabelas clientes e fornecedores; e2e_fornecedores.mjs", nota: "Fornecedores proprios ja existem (ESTADO_ATUAL 05/11); painel diz que faltam" },
  "CSO-07": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-03", dep: "Recomendacao registrada na BIB-0039 (nao aprovar como bloqueio, contraria BIB-0022)" },
  "CSO-08": { dup: "mesma familia de CIO-12 e COO-07 (procedimentos faltantes nos manuais)", dep: "Conhecimento do setor; gerar-catalogo --verificar" },
  "CSO-09": { ad: AD, nat: "O", dup: "sobrepoe CXO-04 (dados reais); BIB-0109" },
  "CSO-10": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-03", dep: "Advogado; BIB-0105 e BIB-0078 (RT a arquiteto registrado no CAU)" },
  "CSO-11": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-03; sobrepoe CMO-05 (metas de captacao)", dep: "BIB-0106" },
  "CSO-12": { ad: AD, est: "DECISÃO DA VOICE", nat: "O", dep: "BIB-0107 (regras de prospeccao e mensagens)" },
  "CSO-13": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-07" },
  "CSO-14": { ad: AD, ev: "ESTADO_ATUAL 04/11" },
  "CSO-15": { ad: AD, nat: "O", dup: "sobrepoe CFO-08 e CEO-08" },
  "CSO-16": { ad: AD, nat: "O" },
  "CSO-17": { ad: AD, nat: "S", dup: "relacionado a CSO-18 e CSO-19 (prospeccao)", dep: "Dados abertos do CNPJ; LGPD" },
  "CSO-18": { ad: AD, ev: "veos_encontrar_contatos, veos_preparar_email, veos_enviar_email (MCP)", dup: "base de CSO-19" },
  "CSO-19": { ad: AD, nat: "O", dep: "Autorizacao do Fernando para envio real; BIB-0107" },
  "CSO-IA": { nat: "O", dep: "Fernando fornece decisoes comerciais; motor dos agentes independente" },
  // ----- Marketing
  "CMO-01": {},
  "CMO-02": { nota: "Geracao de contatos toca prospeccao (congelada); a parte de graficos e independente" },
  "CMO-03": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-04 (alcadas)" },
  "CMO-04": { dep: "Nao pode vazar custos; usar casos sinteticos" },
  "CMO-05": { est: "DECISÃO DA VOICE", nat: "O", dup: "sobrepoe CSO-11 (metas)" },
  "CMO-06": { nota: "Calculo automatico dos indicadores: software; depende de dados reais" },
  "CMO-07": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-07" },
  "CMO-08": {},
  "CMO-09": { nat: "O", dup: "pre-requisito de CMO-10", prox: "Aprovar a rotina do Instagram e comecar a publicar" },
  "CMO-10": { est: "DECISÃO DA VOICE", nat: "M", dep: "Conta e app Meta, autorizacao do Fernando; depende de CMO-09" },
  "CMO-11": { nat: "O" },
  "CMO-IA": { nat: "O", dep: "Fernando fornece material e autorizacoes" },
  // ----- Operacoes
  "COO-01": { ad: AD, ev: "pedidos, estoque, compras e recebimento" },
  "COO-02": { ad: AD, ev: "obra, aceite, garantia, termo em PDF" },
  "COO-03": { ad: AD, ev: "catalogo de produtos e estoque estrategico" },
  "COO-04": { ad: AD, dup: "ligado a CIO-05 (independencia do Zoho)", dep: "BIB-0077; migracao de catalogo (cadastro real)" },
  "COO-05": { ad: AD, nat: "O", dep: "Advogado (contrato e termo de aceite)" },
  "COO-06": { ad: AD, nat: "M", dep: "Login real e anexos PDF; homologacao de obra congelada" },
  "COO-07": { ad: AD, nat: "S", dup: "mesma familia de CIO-12 e CSO-08" },
  "COO-08": { ad: AD, est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-04; sobrepoe CFO-10", nota: "Compras e fornecedores: fluxo congelado" },
  "COO-09": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-07" },
  "COO-IA": { nat: "O", dep: "Fernando fornece prazos e padroes reais" },
  // ----- Tecnologia
  "CIO-01": { ev: "apps/web, supabase/functions, supabase/migrations (59 arquivos); SW veos-v16 em apps/web/sw.js", nota: "ESTADO_ATUAL cita SW veos-v13 (documento desatualizado)" },
  "CIO-02": { nota: "Painel cita MFA como feito, mas a auditoria encontrou 1 membro humano sem MFA e sem fator verificado (CIO-04)" },
  "CIO-03": { ev: "supabase/functions/ia-fila; _shared/ia" },
  "CIO-04": { est: "PENDENTE", nat: "M", dup: "sobrepoe CHRO-03 e CEO-08", dep: "BIB-0046 (MFA); testes de recuperacao em ambiente isolado antes de ativar (Lote 2)" },
  "CIO-05": { ad: AD, est: "PENDENTE", dup: "ligado a COO-04, CSO-05 e CSO-06", dep: "Migracao de cadastros reais e desligamento do Zoho (nao autorizados)" },
  "CIO-06": { est: "IMPLEMENTADO", ev: "MCP: veos_criar_* e veos_atualizar_registro (ESTADO_ATUAL P1-10); e2e_mcp.mjs e e2e_mcp_remoto.mjs", nota: "Painel diz pendente; o MCP ja cria. Parte que cria orcamento/cliente/conta toca fluxos congelados" },
  "CIO-07": { dep: "Custo e DNS: nao alterar DNS nem contratar nesta etapa" },
  "CIO-08": { est: "AGUARDANDO TESTE", nat: "M", ev: "sw.js; e2e_push.mjs; chaves VAPID (ESTADO_ATUAL P1-9)", dep: "Auditoria: nenhuma inscricao real de Web Push; precisa de um aparelho real inscrito", prox: "Fernando liga os avisos em Ajustes > Minha conta e confirma o recebimento" },
  "CIO-09": { nota: "Declarado resolvido pelo Fernando; sem evidencia no repositorio (nao ha como provar aqui)" },
  "CIO-10": { est: "DECISÃO DA VOICE", nat: "M", dup: "ligado a CIO-13 e BIB-0104", dep: "Opcoes de visibilidade do repositorio e impacto no site" },
  "CIO-11": { dep: "Acervo VOICE_360/VOICE360-V2 nao encontrado neste computador; evidencias congeladas", nota: "Nao verificavel nesta maquina" },
  "CIO-12": { dup: "mesma familia de CSO-08 e COO-07" },
  "CIO-13": { est: "PENDENTE", nat: "M", dup: "ligado a CIO-10", nota: "Painel diz feito, mas a Biblioteca ainda tem 1 incidente com estado 'aberto' (contagem agregada de 21/12; nao confirmei se e o BIB-0104, sem ler o conteudo). Manter aberto ate haver comprovacao de encerramento" },
  "CIO-14": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-07" },
  "CIO-15": { ev: "ponte Gmail v2 (ESTADO_ATUAL 10/11)" },
  "CIO-16": { est: "DECISÃO DA VOICE", nat: "O", dep: "Opcional; chave gratuita do Tavily" },
  "CIO-17": { ev: "supabase/functions/brevo; e2e do envio simulado" },
  "CIO-18": { ev: "apps/web/js/domain/email_visual.js" },
  "CIO-19": { nat: "O", prox: "Fernando confere onde o e-mail novo chega (Caixa de entrada ou Lixo eletronico)" },
  "CIO-IA": { nat: "O", dep: "Fernando fornece inventario e decisoes de seguranca" },
  // ----- Pos-venda
  "CXO-01": { ad: AD }, "CXO-02": { ad: AD },
  "CXO-03": { ad: AD, nat: "O", dup: "agrupado em CEO-04 (alcadas e politicas)" },
  "CXO-04": { ad: AD, nat: "O", dup: "sobrepoe CSO-09" },
  "CXO-05": { ad: AD, dup: "DUPLICATA de CFO-13 (manter CFO-13 como mestre)" },
  "CXO-06": { ad: AD },
  "CXO-07": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-07" },
  "CXO-IA": { nat: "O", dep: "Fernando fornece garantia, suporte e precos" },
  // ----- Pessoas
  "CHRO-01": { ev: "tabelas membros/papeis; MFA como regra de perfil protegido" },
  "CHRO-02": { ev: "migracao 20261001220000_lgpd_acessos.sql" },
  "CHRO-03": { nat: "O", dup: "sobrepoe CIO-04", dep: "Decisao de papeis; MFA (BIB-0046)" },
  "CHRO-04": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-04" },
  "CHRO-05": { est: "DECISÃO DA VOICE", nat: "O", dep: "Advogado; BIB-0051 e BIB-0052" },
  "CHRO-06": { nat: "O" },
  "CHRO-07": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-07" },
  "CHRO-IA": { nat: "O", dep: "Fernando fornece equipe e regras" },
  // ----- Secretaria
  "SEC-01": { ev: "caixa de saida, resumo do dia" },
  "SEC-02": { ev: "radar de alertas; varredura a cada 10 min" },
  "SEC-03": { est: "DECISÃO DA VOICE", nat: "O", dep: "Politica de envio: nada sai sem confirmacao" },
  "SEC-04": { est: "AGUARDANDO TESTE", dup: "SUPERADO EM PARTE por 'Agenda por pessoa' (ESTADO_ATUAL P1-6); sobrepoe CSO-05", ev: "tests/online/e2e_agenda.mjs; veos_agenda e veos_criar_evento (MCP)", nota: "Painel diz pendente; a agenda existe. Falta validar no ambiente publicado" },
  "SEC-05": {},
  "SEC-06": { est: "DECISÃO DA VOICE", nat: "O", dup: "agrupado em CEO-07" },
  "SEC-IA": { nat: "O", dep: "Fernando fornece documentos aprovados" },
  // ----- Direcao
  "CEO-01": { ev: "migracao 20261001100000_biblioteca.sql; contagens agregadas de 21/12 (ver docs/VOICE_360_SITUACAO.md)" },
  "CEO-02": {},
  "CEO-03": { est: "DECISÃO DA VOICE", nat: "O", dup: "MESTRE do grupo: CFO-09, CSO-07, CSO-10, CSO-11; 14 propostas em consulta na Biblioteca (21/12)", dep: "Decisao do Fernando; proposta ou silencio nao e aprovacao" },
  "CEO-04": { est: "DECISÃO DA VOICE", nat: "O", dup: "MESTRE do grupo de alcadas: CFO-10, CMO-03, COO-08, CHRO-04, CXO-03", dep: "9 alcadas com autoridade indefinida (21/12)" },
  "CEO-05": { est: "DECISÃO DA VOICE", nat: "O", dup: "sobrepoe CFO-12", dep: "Os 50 itens do plano estavam propostos (21/12)" },
  "CEO-06": { est: "DECISÃO DA VOICE", nat: "O" },
  "CEO-07": { est: "DECISÃO DA VOICE", nat: "O", dup: "MESTRE do grupo de estruturas: CFO-15, CSO-13, CMO-07, COO-09, CIO-14, CXO-07, CHRO-07, SEC-06" },
  "CEO-08": { nat: "O", dup: "sobrepoe CIO-04 e CSO-15" },
  "CEO-09": { est: "DECISÃO DA VOICE", nat: "O", dep: "Registrar como decisao na Biblioteca; declarado pelo fundador em 04/11 (MCP), falta registro formal" },
  "CEO-10": { nat: "M", ev: "supabase/functions/entrevista; tests/online/e2e_entrevista.mjs", nota: "Auditoria: 7 de 80 respostas. Blocos que dependem da secao 5 ficam adiados", dep: "Fernando responde; nao alterar cadastros reais" },
  "CEO-IA": { nat: "O", dep: "Fernando avalia pareceres (retorno semanal); motor de licoes ja existe (migracao 20261221130000)" },
};

const SIGLAS = { financas: "CFO", vendas: "CSO", marketing: "CMO", operacoes: "COO", tecnologia: "CIO", posvenda: "CXO", pessoas: "CHRO", secretaria: "SEC", direcao: "CEO" };
const PRIO = { agora: "Alta", depois: "Media", final: "Baixa" };
const cel = (s) => String(s ?? "").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
const corta = (s, n) => { const x = cel(s); return x.length > n ? x.slice(0, n - 1).trimEnd() + "…" : x; };

const linhas = [];
const vistos = new Set();
for (const d of DIRETORES) {
  for (const t of d.topicos) {
    vistos.add(t.id);
    const m = MAPA[t.id] ?? {};
    // estado base
    let base = m.est;
    if (!base) {
      if (t.estado === "feito") base = "IMPLEMENTADO";
      else if (t.estado === "bloqueado") base = "BLOQUEADO";
      else base = "PENDENTE";
    }
    const nat = m.nat ?? (t.dono === "Claude" ? "S" : "O");
    const estado = m.ad ? `ADIADO-SEÇÃO-5 (base: ${base})` : base;
    const evidencia = [`Painel: ${t.fonte}`, m.ev, t.estado === "feito" ? "sem teste reexecutado nesta matriz" : null].filter(Boolean).join("; ");
    const ambiente = t.estado === "feito" || m.ev ? "codigo local + documentacao (nao conferido no publicado/Supabase)" : "painel/documentacao";
    const dep = m.dep ?? (nat !== "S" && t.estado !== "feito" ? `Acao ou decisao de ${t.dono}` : "—");
    const prox = m.prox ?? (m.ad ? "Aguardar reabertura da secao 5 pelo Fernando" : t.estado === "feito" ? "Validar no ambiente publicado (sob pedido de teste)" : t.passos?.[0] ?? "—");
    linhas.push({
      id: t.id, dir: SIGLAS[d.id] ?? d.sigla, req: t.titulo, evidencia, ambiente, versao: `local ${sha}`,
      resp: t.dono, dep, prio: m.ad ? "Congelada" : PRIO[t.quando] ?? t.quando, crit: t.pronto || "—", prox,
      estado, base, ad: !!m.ad, nat, painel: t.estado, dup: m.dup, nota: m.nota,
    });
  }
}
const orfaos = Object.keys(MAPA).filter((k) => !vistos.has(k));
if (orfaos.length) console.warn("AVISO: IDs do mapa que nao existem no painel:", orfaos.join(", "));

const conta = (f) => linhas.filter(f).length;
const grupoEstado = (l) => l.estado.startsWith("ADIADO") ? "ADIADO-SEÇÃO-5" : l.estado;
const estados = ["IMPLEMENTADO", "VALIDADO", "PENDENTE", "AGUARDANDO TESTE", "DECISÃO DA VOICE", "BLOQUEADO", "ADIADO-SEÇÃO-5"];
const resumo = estados.map((e) => `| ${e} | ${conta((l) => grupoEstado(l) === e)} |`).join("\n");
const porPainel = ["feito", "andamento", "pendente", "bloqueado"].map((e) => `${e}: ${conta((l) => l.painel === e)}`).join(" | ");

const cab = "| ID | Diretoria | Requisito | Evidência | Ambiente | Versão observada | Responsável | Dependência | Prioridade | Critério de aceite | Próxima ação | Estado |\n|---|---|---|---|---|---|---|---|---|---|---|---|";
const row = (l) => `| ${l.id} | ${l.dir} | ${corta(l.req, 90)} | ${corta(l.evidencia, 160)} | ${l.ambiente} | ${l.versao} | ${l.resp} | ${corta(l.dep, 140)} | ${l.prio} | ${corta(l.crit, 120)} | ${corta(l.prox, 120)} | ${l.estado} |`;

const sec = (titulo, fil) => { const ls = linhas.filter(fil); return `### ${titulo} (${ls.length})\n\n${ls.length ? cab + "\n" + ls.map(row).join("\n") : "_nenhum_"}\n`; };

const md = `# Matriz de acompanhamento e verdade do projeto

> **Gerado por \`node scripts/gerar-matriz.mjs\`. Não editar à mão**: edite o mapa de reconciliação no script e gere de novo.
> Fonte: \`apps/web/js/data/pendencias_projeto.js\` (${linhas.length} tópicos, inalterado) cruzado com README, PLANO_EXECUCAO, DECISOES,
> CONTINUIDADE, ESTADO_ATUAL, PROXIMA_SESSAO, código e migrações. Divergências em \`docs/RECONCILIACAO_PENDENCIAS.md\`.

**Versão observada:** repositório local \`${sha}\`. O site publicado e o Supabase **não foram conferidos** por esta matriz. Por isso nenhum item está VALIDADO.

## Como ler os estados

| Estado | Significado |
|---|---|
| IMPLEMENTADO | Existe no código/documentação e o painel diz "feito", **sem** evidência de teste demonstrada no ambiente. |
| VALIDADO | Só com evidência demonstrada no ambiente indicado. **Nenhum item hoje.** |
| PENDENTE | Falta construir (software) ou executar (ação da VOICE). |
| AGUARDANDO TESTE | Há implementação, falta teste/validação no ambiente publicado ou com pessoa real. Não execute testes sem pedido do Fernando. |
| DECISÃO DA VOICE | Depende de decisão de Fernando, contador, jurídico ou direção. Proposta, precedente ou silêncio não é aprovação. |
| BLOQUEADO | Impedido por custo, fonte inexistente ou dependência externa. |
| ADIADO-SEÇÃO-5 | Fluxo congelado por ordem do Fernando (produtos, clientes/parceiros, prospecção, orçamentos, aprovação comercial, pedidos, contratos, compras, estoque, obras, financeiro operacional, pós-venda/suporte). Entre parênteses, a situação de base. Só Fernando reabre. |

## Resumo

| Estado | Tópicos |
|---|---|
${resumo}
| **Total** | **${linhas.length}** |

Estado no painel atual: ${porPainel}.
Natureza: software ${conta((l) => l.nat === "S")} | operacional da VOICE ${conta((l) => l.nat === "O")} | mista ${conta((l) => l.nat === "M")}.

## 1. Pendências do SOFTWARE (o Claude constrói) fora do congelamento

${sec("Pendente ou em andamento", (l) => l.nat === "S" && !l.ad && l.base !== "IMPLEMENTADO")}
${sec("Implementado, falta validar no ambiente", (l) => l.nat === "S" && !l.ad && l.base === "IMPLEMENTADO")}
## 2. Pendências OPERACIONAIS e decisões da VOICE fora do congelamento

${sec("Decisões da VOICE", (l) => l.nat !== "S" && !l.ad && l.base === "DECISÃO DA VOICE")}
${sec("Ações e dados da VOICE", (l) => l.nat === "O" && !l.ad && l.base !== "DECISÃO DA VOICE")}
${sec("Mistas (software e VOICE)", (l) => l.nat === "M" && !l.ad && l.base !== "DECISÃO DA VOICE")}
## 3. Aguardando teste ou bloqueados

${sec("Aguardando teste", (l) => !l.ad && l.base === "AGUARDANDO TESTE")}
${sec("Bloqueados", (l) => !l.ad && l.base === "BLOQUEADO")}
## 4. Congelados (ADIADO-SEÇÃO-5)

${sec("Fluxos adiados", (l) => l.ad)}
## 5. Duplicatas, sobreposições e divergências por ID

| ID | Observação |
|---|---|
${linhas.filter((l) => l.dup || l.nota).map((l) => `| ${l.id} | ${[l.dup, l.nota].filter(Boolean).map(cel).join(" / ")} |`).join("\n")}
`;

if (process.argv.includes("--stdout")) {
  console.log(resumo);
} else {
  writeFileSync(join(RAIZ, "docs/MATRIZ_ACOMPANHAMENTO.md"), cabecalhoDe(join(RAIZ, "docs/MATRIZ_ACOMPANHAMENTO.md")) + md.replace(/\r?\n/g, "\n"), "utf8");
  console.log(`Matriz gerada: ${linhas.length} topicos (repo ${sha})\n${resumo}`);
}
