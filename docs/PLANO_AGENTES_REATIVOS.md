---
type: Histórico
title: "Plano dos diretores-agentes"
description: "Plano de 21/12/2026 para os diretores agirem sozinhos quando algo acontece."
tags: [ia, agentes]
---

# Plano: diretores-agentes que agem sozinhos (21/12/2026)

Objetivo (Fernando): cada diretor tem o conhecimento do seu setor e **age sozinho quando algo acontece**, sem esperar
ordem. Ex.: orçamento novo no Comercial → o CFO confere margem, preço e alçada pela Política sozinho. Uma atividade que
envolve 3 setores acorda os 3 diretores.

## O que o VEOS já tem (lido do código, não testado nesta rodada)
- Motor de IA com várias fontes em fila (Gemini, Mistral, OpenRouter, Groq, NVIDIA, OpenAI), ferramentas por setor, manuais
  por diretor, conferência dos valores e trilha em `ia_execucoes` (`_shared/ia/*`).
- Vigias com regras fixas por setor (`*_vigia.ts`, `_shared/regras/*`) e `pg_cron` + `pg_net` chamando funções.
- Alertas, tarefas, Radar, push, Biblioteca de decisões, MCP.
- O que falta: o **gatilho por acontecimento**. Hoje o vigia roda por horário e a IA responde quando perguntada.

## Pesquisa (fontes do fabricante ou blogs; conferir antes de depender)
| Opção | Veredito para o VEOS |
|---|---|
| LangGraph, CrewAI, AutoGen (Python) | bons para fluxos complexos, mas exigem servidor próprio; o VEOS roda em Edge Functions (Deno), sem build, plano grátis. **Não adotar.** |
| Mastra, Inngest AgentKit (TypeScript, execução durável) | combinam com TypeScript; Inngest/Mastra pedem serviço externo. **Reserva** se a fila nativa não bastar. |
| pgflow (fluxos sobre pgmq e Edge Functions) | combina com o Supabase; projeto jovem. **Observar.** |
| OpenExecutive (8 agentes CSO/CFO/CHRO/GC/COO/CMO/CPO), OneManCompany, Kortix CompanyOS (agentes por evento), Paperclip, FideliOS | bom para **copiar a divisão de papéis e a memória**; são projetos jovens, em Python/Docker, com hospedagem própria. **Referência, não base.** |
| **Padrão Supabase: gatilho no banco → fila (pgmq) → Edge Function** (documentado pelo Supabase para trabalhos assíncronos) | **Escolhido.** Sem servidor novo, sem custo extra, usa o que já existe. |

## Recomendação
**Arquitetura própria sobre o Supabase, com cada diretor como "assinante" de eventos**, em vez de um framework de fora.

1. **Barramento de eventos**: tabela `eventos_negocio` (tipo, registro, setor de origem, dados, chave única). Gatilhos no
   banco gravam nela quando nasce/muda orçamento, pedido, compra, parcela, cliente, chamado, e-mail com problema, falha de sincronização.
2. **Mapa de assinaturas**: tabela "quem acorda com o quê" (evento → diretores interessados + qual conferência).
3. **Despachante** (Edge Function, acionada pelo gatilho e por `pg_cron` como rede de segurança): pega o evento da fila (pgmq)
   e roda **uma conferência por diretor interessado**.
4. **Cada diretor-agente**, em 2 camadas: (a) **regras determinísticas** que já existem (margem, alçada, estoque, LGPD…),
   baratas e confiáveis; (b) **IA só para julgamento**, usando os manuais e ferramentas do setor, com conferência dos valores.
5. **Saída sempre revisável**: parecer na Biblioteca, alerta no Radar, tarefa para o responsável, push. O agente **não aprova,
   não paga, não envia** sem o dono (mantém as travas atuais).
6. **Trava de segurança**: chave de idempotência (não repete), limite de profundidade (agente não acorda agente em laço), teto
   de chamadas/dia por provedor, trilha completa em `ia_execucoes`.

## Qual IA colocar nos diretores
- Os modelos **gratuitos pequenos** já mostraram erro (contradição, inventar dado) nos docs; para agentes que vigiam sozinhos
  isso é o maior risco. Recomendo: **regras fixas primeiro**; para o julgamento, um modelo **pago pequeno e rápido com bom uso de
  ferramentas** (ex.: família Claude Haiku ou GPT-mini, a decidir), mantendo os gratuitos como reserva. Custo esperado baixo
  (só roda quando há evento). **Preço e limites: conferir nas páginas dos provedores.** Decisão de pagar é do Fernando (BIB-0092).
- Um modelo mais forte só para o CEO e para casos de 3+ setores.

## Eventos → diretores (primeira versão)
| Evento | Acordam |
|---|---|
| Orçamento criado/alterado | CFO (margem, preço da Política, alçada), COO (estoque e prazo), CSO (cadência/follow-up) |
| Orçamento aceito / pedido criado | CFO (parcelas, RT/comissão, caixa), COO (compras e reservas), SEC (aceite/contrato), CXO (garantia/pós-venda) |
| Compra registrada/recebida | CFO (conta a pagar), COO (saldo e custo médio) |
| Parcela vencida / pagamento | CFO (caixa), CSO (cobrança com o cliente/arquiteto) |
| Cliente ou lead novo | CSO (cadência), CMO (origem), SEC (consentimento LGPD) |
| E-mail voltou/spam/descadastro | CMO, CIO (reputação do domínio), CSO |
| Falha de sincronização/saúde | CIO |
| Novo colaborador/ausência (futuro) | CHRO, COO |
| Chamado de suporte (futuro) | CXO, COO, CFO (horas/peças) |

## Fases (para a fila, depois do fechamento da estrutura)
1. Barramento + mapa + despachante, ligados a **um caso**: orçamento criado → CFO confere sozinho.
2. Pedido aceito → CFO, COO, SEC (caso de 3 setores).
3. Demais eventos da tabela, um por vez, cada um com teste.
4. Painel "o que os diretores fizeram sozinhos" (por evento, custo e resultado) e ajuste fino.

## Correção de rumo (21/12/2026, mesma tarde): os diretores têm de ser agentes de IA de verdade
Fernando: o objetivo é um organismo vivo, com IA em cada diretor; as regras fixas sozinhas não bastam.
Treinar um modelo do zero é inviável (custo de centenas de milhões). O caminho é **usar um modelo de ponta já pronto como
cérebro** e construir o "organismo" em volta: memória, gatilhos, ferramentas e travas.

**Melhor caminho: Claude (Anthropic) com Managed Agents** — agentes persistentes e versionados, hospedados pela Anthropic
(beta; conferir no momento da construção): 
- 1 agente por diretor (CFO, COO, CSO, CMO, CXO, CHRO, CIO, SEC, CEO), com o manual do setor como instrução.
- **Ferramentas**: o MCP do VEOS que já existe (leitura e criação), com permissões por setor; ações irreversíveis exigem confirmação do dono.
- **Memória própria** por diretor (aprende com o que acontece e com as decisões do Fernando).
- **Gatilho por evento**: o banco grava o evento, uma Edge Function abre uma sessão de cada agente interessado; também rotinas agendadas (cron).
- **Vários agentes juntos** quando a atividade envolve 3 setores; um "resultado com critérios" (rubrica) confere a qualidade do parecer.
- Cálculo continua em **ferramentas determinísticas** (margem, alçada, impostos): a IA decide o que conferir e interpreta; não faz conta de cabeça.
- Modelos: Haiku 5.5 nas conferências de rotina, Sonnet 5.5 no julgamento, Opus 5.5 no CEO e em casos de 3+ setores
  (preços de tabela em 03/11/2026; reconfirmar). Exige conta da API da Anthropic com cobrança (separada da assinatura do Claude).
- Alternativa mais simples para a 1ª fase: a API Messages com ferramentas dentro das Edge Functions (sem memória gerenciada).
