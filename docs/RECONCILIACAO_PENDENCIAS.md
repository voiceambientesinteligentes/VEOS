---
type: Situação
title: "Reconciliação das pendências (21/12/2026)"
description: "Diferenças entre o painel de pendências e a realidade, duplicatas e decisões do Fernando."
tags: [pendencias]
---

# Reconciliação do painel de pendências (21/12/2026)

Base: `apps/web/js/data/pendencias_projeto.js` **sem alteração** (histórico preservado), repositório local `1f8f8ca`.
A matriz completa, por ID, está em `docs/MATRIZ_ACOMPANHAMENTO.md` (gerada por `node scripts/gerar-matriz.mjs`; o mapa
de reconciliação mora dentro do script). Este arquivo resume só as divergências.

## Números

- O painel hoje tem **114 tópicos** (32 feitos, 5 em andamento, 73 pendentes, 4 bloqueados). A auditoria falava em 104
  (32, 3, 65, 4): a diferença são os 9 tópicos `-IA` por diretor e `CEO-10` (entrevista), acrescentados em 21/12, mais
  2 tópicos que passaram a "andamento".
- Matriz: 18 IMPLEMENTADO, 0 VALIDADO, 23 PENDENTE, 2 AGUARDANDO TESTE, 30 DECISÃO DA VOICE, 3 BLOQUEADO, 38 ADIADO-SEÇÃO-5.
- Natureza: 46 de software, 61 operacionais da VOICE, 7 mistas.
- **Nenhum item está VALIDADO**: nenhum teste foi reexecutado nem o site/Supabase foram conferidos pela matriz. Os
  resultados de teste que o painel cita (por exemplo "banco 25/25") são históricos.

## Divergências entre painel e realidade

| ID | Painel | Realidade encontrada | Tratamento na matriz |
|---|---|---|---|
| CIO-06 (MCP ampliado) | pendente | MCP já tem `veos_criar_*` e atualização de registros (ESTADO_ATUAL P1-10) | IMPLEMENTADO; criação de orçamento/cliente/conta toca fluxos congelados |
| SEC-04 (agenda) | pendente | "Agenda por pessoa" existe (P1-6) e `tests/online/e2e_agenda.mjs` | AGUARDANDO TESTE; superado em parte |
| CIO-08 (Web Push) | andamento | inscreve o aparelho, mas a auditoria viu 0 inscrições reais | AGUARDANDO TESTE (precisa aparelho real) |
| CSO-05 (funil próprio) | andamento | botão "Levar ao funil" do CRM antigo existe (P1-7) | ADIADO-SEÇÃO-5 |
| CSO-06 (clientes e fornecedores) | andamento, "falta fornecedores" | fornecedores próprios existem (05/11, FOR-) | ADIADO-SEÇÃO-5 |
| CIO-13 (exposição de chave, BIB-0104) | feito | Biblioteca tem 1 incidente "aberto" (contagem agregada; não li o conteúdo para confirmar que é este) | PENDENTE até comprovar encerramento |
| CIO-02 (MFA e usuários) | feito | auditoria: 1 membro humano sem MFA/fator verificado | continua IMPLEMENTADO; validação real em CIO-04 |
| CIO-09 (chaves trocadas) | feito | declarado pelo Fernando; sem prova no repositório | IMPLEMENTADO, sem VALIDADO |
| CIO-01 / docs | SW `veos-v13` em ESTADO_ATUAL | `apps/web/sw.js` está em `veos-v16` | documento desatualizado (corrigir no ESTADO_ATUAL, fora deste lote) |
| CFO-11, CIO-11 (acervo) | bloqueado | o VOICE_360 não existe neste computador | continuam BLOQUEADO; ver `docs/VOICE_360_SITUACAO.md` |

## Duplicatas e sobreposições

- **Duplicata exata:** CXO-05 = CFO-13 (receita recorrente de contratos de suporte). Mestre: CFO-13.
- **Decisões agrupáveis em CEO-03** (propostas da Biblioteca): CFO-09, CSO-07, CSO-10, CSO-11.
- **Alçadas em CEO-04:** CFO-10, CMO-03, COO-08, CHRO-04, CXO-03.
- **Estruturas de setor em CEO-07:** CFO-15, CSO-13, CMO-07, COO-09, CIO-14, CXO-07, CHRO-07, SEC-06.
- **Plano da VOICE:** CFO-12 e CEO-05 (PL-049/PL-050 dentro do plano de 50 itens).
- **Metas:** CSO-11 e CMO-05. **Primeiro uso real:** CFO-08, CSO-15, CEO-08. **Acessos/MFA:** CIO-04, CHRO-03, CEO-08.
- **Procedimentos faltantes nos manuais:** CSO-08, COO-07, CIO-12 (mesma família). **Agenda:** CSO-05 e SEC-04.
- **Dados reais:** CSO-09 e CXO-04. **Migração do Zoho:** COO-04, CIO-05, CSO-05, CSO-06.

Não removi nem renumerei nenhum tópico: a reconciliação é só na matriz.

## Software x operacional da VOICE

- **Software (Claude):** CMO-04, CMO-06, CSO-08, CIO-12, SEC-05 (fora do congelamento); IMPLEMENTADOS aguardando validação:
  CFO-01, CMO-01, CMO-02, CMO-08, CIO-01 a CIO-03, CIO-15, CIO-17, CIO-18, CHRO-01, CHRO-02, SEC-01, SEC-02, CEO-01, CEO-02,
  CIO-06.
- **Operacional da VOICE:** decisões (30 tópicos, lista na matriz, seção 2) e ações como CIO-19, CHRO-03, CHRO-06,
  CMO-09, CMO-11, CEO-08, CEO-10 e os nove `-IA`.
- **Mistas:** CIO-04, CIO-08, CIO-10, CIO-13, CMO-10, CEO-10 (e COO-06, adiada).

## Congelados (ADIADO-SEÇÃO-5)

38 tópicos: CFO-02, 03, 04, 06, 07, 08, 13, 14, 16; CSO-01 a 06, 09, 12, 14 a 19; COO-01 a 08; CXO-01 a 06; CIO-05.
A situação de base fica na matriz entre parênteses. Nada nesses fluxos foi alterado.
Sobreposições que precisam de cuidado ao reabrir: RT (CFO-04 com CSO-10), preço de tabela (CFO-16) e MCP que cria
orçamento/cliente/conta (CIO-06).

## Bloqueados (fora do congelamento)

CFO-11 e CIO-11 (dependem do acervo VOICE_360, ausente neste computador) e CIO-07 (domínio próprio: custo e DNS;
nada foi alterado). CFO-14 (NF) também está bloqueado, mas conta como ADIADO-SEÇÃO-5.

## Decisões que dependem do Fernando

1. Reabrir ou não a seção 5 (só ele pode). 2. As 14 propostas em consulta e as 9 alçadas indefinidas (CEO-03, CEO-04).
3. Aprovar o Plano da VOICE (CEO-05). 4. Declarar "concluído" (CEO-06). 5. Onde está o acervo VOICE_360 (ver doc próprio).
Sem decisão registrada, nada foi tratado como aprovado.
