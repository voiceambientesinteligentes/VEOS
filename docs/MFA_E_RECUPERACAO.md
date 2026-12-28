---
type: Segurança e backup
title: "MFA e recuperação de acesso"
description: "Segundo fator da direção, recuperação de acesso e efeito no MCP."
tags: [login, mfa]
---

# MFA da direção, recuperação de acesso e compatibilidade com o MCP

Lote E, tarefa 3. Descrição do ESTADO REAL a partir do código (`apps/web/js/auth.js`, `apps/web/js/main.js`, `apps/web/js/ui/views/usuarios.js`, `supabase/functions/api/index.ts`, `conta.ts`, `sistema.ts`, `mcp_remoto.ts`, `functions/mcp/index.ts`, migração `20261001150000_membros_gestao.sql`, `docs/DECISOES.md`) e de contagens agregadas. **Nada foi ativado, nada foi alterado no banco ou no Auth.**

Decisão pendente: **BIB-0046 (exigir MFA da direção)**. Criada em 01/10/2026 como proposta, em consulta. Proposta não é aprovação. Responsável: Fernando.

## 1. Estado real (21/12/2026)

| Item | Estado |
|---|---|
| MFA TOTP no Supabase Auth | Habilitado no `config.toml` (`enroll_enabled` e `verify_enabled` = true); gratuito. IMPLEMENTADO. |
| Cadastro do app autenticador | Tela "Minha conta" (QR + chave); `auth.js` usa `factors`, `challenge`, `verify`. IMPLEMENTADO; "MFA com app real" consta como NÃO VALIDADO em `ESTADO_ATUAL.md`. |
| Exigência por membro | Coluna `membros.exige_mfa` (padrão false). A API recusa com `403 mfa_necessario` se `exige_mfa` e o token não é `aal2` (`api/index.ts`). IMPLEMENTADO e coberto por teste online (`e2e_sistema.mjs`, passo "MFA exigido e sessão sem código"). |
| Quem pode exigir/dispensar | Só direção, via `membro_gerir` (RPC). Exigir só se a pessoa já tem fator verificado (`tem_mfa`); dispensar exige motivo; tudo em `membros_historico`. IMPLEMENTADO (teste de banco 10 e 11). |
| Situação dos membros | Consulta: 0 fatores TOTP verificados no projeto; 0 membros com `exige_mfa`; 2 membros de direção ativos (1 real, 1 robô de teste). A direção real NÃO tem MFA hoje. |
| Login | Link mágico por e-mail (sem senha; cadastro de novos usuários desligado). A sessão do link nasce `aal1`; se `exige_mfa`, `main.js` mostra o pedido do código. |
| MCP local (Claude Code) | `POST /conta/mcp` recusa quem tem `exige_mfa`; a sessão criada por `generate_link` + `verify` nasce `aal1`, e a API recusaria de qualquer forma. A tela esconde o botão. |
| MCP remoto (`mcp`) | Autenticado só pelo segredo na URL. `donoDoLink` lê papel e `ativo`, NÃO lê `exige_mfa` nem `aal`. O link vale 1 a 90 dias (padrão 30), escopo `consulta` ou `completo`, só para direção. Quem tem MFA exigido ainda consegue CRIAR o link (a sessão que cria é `aal2`); depois o link age como ele sem segundo fator. O texto da tela já avisa ("sem pedir senha nem código MFA: trate como uma senha"). |

## 2. Incompatibilidades e riscos

1. **Trancar o único administrador (risco principal).** Há uma única direção humana real. Se ela exigir MFA, perder o celular/app e não tiver outro fator, ela não passa em `/api/me` (403 `mfa_necessario`). Nenhuma outra pessoa pode "dispensar" (a direção é uma só e o desativar-a-si-mesmo é proibido). A tela diz "peça à direção para dispensar", o que não resolve com um único diretor. Recuperação só por fora do VEOS: console do Supabase (apagar o fator em Authentication > Users, ou `exige_mfa=false` por SQL com a chave de serviço) ou Auth Admin API. Isso depende da conta Supabase dona do projeto (que, por sua vez, deve ter 2FA e recuperação próprios; a confirmar).
2. **Remoção do fator.** Usuário com `exige_mfa` não consegue remover o próprio fator pela tela (botão desabilitado), correto; mas uma sessão `aal1` não remove um fator verificado (regra do Auth, a confirmar em teste), então a mensagem orienta "entre de novo usando o código".
3. **MCP remoto contorna o MFA** (seção 1). Aceitar como risco consciente, ou exigir `aal2` na criação do link (já é, por herdar a sessão) e encurtar a validade/escopo. O link de 90 dias é a decisão registrada em 063a901.
4. **Um único fator.** `formCodigoMfa` usa `fatores[0]`; sem fator de reserva nem códigos de recuperação (TOTP do Supabase não oferece códigos de reserva; a confirmar na documentação da versão em uso).
5. **Alternância de papel.** Desativar ou rebaixar a direção encerra o poder dos links MCP (`donoDoLink` relê o papel). Bom.
6. **Cache e sessões.** Refresh tokens continuam válidos até logout global; "Sair de todas as sessões" existe em `conta/sair-de-tudo`.
7. **Link mágico e MFA.** Quem controla a caixa de e-mail passa o primeiro fator; o segundo fator só protege se `exige_mfa` estiver ligado. Proteger também a conta de e-mail e a conta Supabase/GitHub.

## 3. Recomendação (para o Fernando decidir; responsável: Fernando; impacto: segurança da direção x risco de bloqueio)

1. Antes de ativar: cadastrar DOIS fatores/dispositivos (celular e um segundo app ou gerenciador de senhas que gere TOTP) ou, melhor, convidar uma SEGUNDA pessoa de direção de confiança (decisão de organização) que possa dispensar o MFA do primeiro.
2. Guardar fora do VEOS e fora do repositório: o procedimento de recuperação administrativa (quem entra no console Supabase, com qual e-mail, e com qual segundo fator).
3. Só então marcar `exige_mfa` (a regra do banco já impede sem fator verificado).
4. MCP: manter links curtos (7 a 30 dias), escopo `consulta` por padrão, e mostrar o aviso de que o link não passa por MFA. Alternativa futura: OAuth do Supabase para o conector (já listada em CONTINUIDADE como "mais forte no futuro").
5. Não enfraquecer o segundo fator: não criar rota de "dispensar sem código" para a própria pessoa.

## 4. Plano de validação em ambiente isolado (preparado, não executado)

Pré-requisito: projeto Supabase SEPARADO (ver `PROCEDIMENTO_RESTAURACAO_ISOLADA.md`), com as migrações aplicadas, agendamentos desligados, e-mails simulados (`@veos-teste.invalid`). Nenhum passo em produção.

1. Criar 2 usuários de direção de teste (A, B) e 1 de finanças.
2. A cadastra TOTP (secret de teste); confere `fatoresMfa` verificado; sessão passa a `aal2`.
3. B (direção) aplica `exigir_mfa` em A: deve funcionar (A tem fator). Aplicar em finanças sem fator: deve recusar (já coberto por teste de banco).
4. Sessão `aal1` de A em `/api/me`: espera `403 mfa_necessario`; após `verify`, espera 200.
5. `POST /conta/mcp` com A (exige MFA): espera 403; com finanças sem MFA: 200 (e `mcp_acesso` no histórico).
6. Criar link MCP remoto com A (sessão aal2), chamar `tools/list` e uma leitura: confirma o comportamento "link vale sem MFA" e a gravação em `mcp_chamadas`.
7. Simular a perda do fator: remover o fator de A pelo Auth Admin; verificar que B consegue `dispensar_mfa` com motivo; verificar que, com SÓ A de direção ativo, apenas o procedimento administrativo (console/SQL) recupera.
8. Simular "nunca fica sem direção": tentar desativar o último diretor deve falhar.
9. Registrar a evidência (códigos HTTP e contagens, sem segredos) e só então apresentar a decisão BIB-0046.

Estado: AGUARDANDO TESTE (depende de pedido do Fernando para executar e do projeto isolado). DECISÃO DA VOICE: BIB-0046.

## 5. O que não foi verificado

- O comportamento real do Auth ao remover fator em sessão `aal1`, o limite de fatores e a existência de códigos de recuperação na versão atual (a confirmar na documentação oficial e em teste).
- A configuração de 2FA da conta Supabase e da conta GitHub (fora do repositório).
- Nenhum login real foi feito por este trabalho.
