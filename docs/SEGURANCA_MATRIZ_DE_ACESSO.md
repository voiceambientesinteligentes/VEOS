---
type: Segurança e backup
title: "Matriz de acesso"
description: "Quem pode ver e fazer o quê, por papel e por agente, e conferência das regras do banco."
tags: [acesso, rls, papeis]
---

# Matriz de acesso humano e dos agentes, e conferência de RLS, grants e visões

Lote E, tarefa 2. Fonte: constantes de papel em `supabase/functions/api/*.ts`, migrações e consultas agregadas (`pg_class`, `pg_policy`, `pg_proc`, `information_schema`, `storage.buckets`, `cron.job` sem comando) ao projeto vinculado em 21/12/2026. Nenhum dado de negócio foi lido. Nada foi aplicado ao banco.

Estados: IMPLEMENTADO = existe no código; VALIDADO = comprovado em ambiente (não afirmado aqui); AGUARDANDO TESTE = precisa de teste; DECISÃO DA VOICE; ADIADO-SEÇÃO-5.

## 1. Os nove papéis

`direcao, financas, operacoes, tecnologia, marketing, vendas, secretaria, posvenda, pessoas` (constante `PAPEIS` em `api/sistema.ts`). Um membro tem um papel; o "cargo" é só rótulo/tarefas. Estado atual (contagens): 6 membros ativos (2 direção, 2 finanças, 2 vendas); só 1 é pessoa real, os demais são robôs de teste. Nenhum com MFA exigido; nenhum fator MFA verificado.

## 2. Camadas de autorização (fato)

1. Navegador: chave pública + login; sem acesso direto às tabelas (RLS ligado, zero políticas, nesta consulta: 93 tabelas, 0 sem RLS).
2. API: valida token, exige cadastro ativo em `membros`, aplica constantes de papel por rota, exige `Idempotency-Key` em escritas e valida MFA (`aal2`) para quem tem `exige_mfa`.
3. Regras no banco: RPCs `membro_gerir`, `registrar_orcamento`, `bib_pode_ver`, triggers de histórico append-only etc. Executam com a chave de serviço (as RPCs sensíveis têm `revoke execute ... from public, anon, authenticated`).
4. Sem RLS por linha efetiva para usuários: a conferência "por linha" é feita no código (`filtroAutor`, `acessiveis`, `bib_pode_ver`).

## 3. Matriz humana por papel (leitura L, criação C, alteração A, aprovação P, exportação E, administração D)

Legenda: um papel marcado vale conforme a constante da rota indicada. "-" = sem acesso pela API. Setor financeiro e de pessoas são RESTRITOS (`RESTRITOS` em setores.ts). Linhas ADIADO-SEÇÃO-5 estão só inventariadas.

| Domínio (rota) | direcao | financas | vendas | operacoes | marketing | posvenda | secretaria | tecnologia | pessoas |
|---|---|---|---|---|---|---|---|---|---|
| Setores vivos: radar, registros, tarefas, alertas | L C A (todos os setores) | L C A (financas e abertos) | L C A (abertos) | idem | idem | idem | idem | idem | L C A (pessoas e abertos); NÃO vê financas |
| Setor Finanças (registros/alertas) e Pessoas | L C A | só Finanças | - | - | - | - | - | - | só Pessoas |
| Financeiro: projetos | L C A | L C A | - | - | - | - | - | - | - |
| Caixa real (extrato, conciliação, DRE, 13 semanas) | L C A | L C A | - | - | - | - | - | - | - |
| CFO (formulário, diagnóstico, preço) | L C A | L C A | - | - | - | - | - | - | - |
| Comercial: ver | L | L | L | - | L | L | - | - | - |
| Comercial: cadastrar (cliente/lead) | C A | C A | C A | - | C A | C A | - | - | - |
| Comercial: orçamento próprio (ciclo) | C A | C A | C A | - | - | - | - | - | - |
| Comercial: decisões do fundador (implantação) | P | - | - | - | - | - | - | - | - |
| Pedidos/fluxo (ADIADO-SEÇÃO-5) | L C A P | L (parcelas, NF: C A) | L C A (pedido) | L (execução: C A) | - | - | - | - | - |
| Compras/fornecedores (ADIADO-SEÇÃO-5) | L C A | L; pagar: C A | - | L C A | - | - | - | - | - |
| Produtos/catálogo (ADIADO-SEÇÃO-5) | L C A; preço de venda e exclusão | L; custo A | L | L; custo A; editar | L (leitura base) | L (base) | L (base) | - | - |
| Contratos de suporte (ADIADO-SEÇÃO-5) | L C A receber | L C A receber | L | - | - | L C A | - | - | - |
| Zoho (espelho e edição) | L, conectar/desconectar | por produto | por produto | por produto | por produto | por produto | por produto | por produto | - |
| Biblioteca | L C A P (conforme autoridade) | L (filtrada por `bib_pode_ver`) | idem | idem | idem | idem | idem | idem | idem |
| Plano da VOICE | L C A P | L (área) | L (área) | L (área) | L (área) | L (área) | L (área) | L (área) | L (área) |
| Perguntas aos diretores | L (todas), A, gravar resposta | L (próprias e do setor) | idem | idem | idem | idem | idem | idem | idem |
| Mensagens/e-mail preparado | L C A, enviar | L C A; enviar se for do setor ou autor | idem | idem | idem | idem | idem | idem | idem |
| Caixa de e-mail e Gmail, agenda | L C (agenda) D (conectores) | - | - | - | - | - | L C (agenda) | - | - |
| Pesquisa na web | L | L | L | L | L | L | L | L | L |
| Entrevista guiada | L C A | - | - | - | - | - | - | - | - |
| MCP remoto (criar/revogar link) | D | - | - | - | - | - | - | - | - |
| Usuários e acessos (convidar, papel, desativar, MFA) | D | - | - | - | - | - | - | - | - |
| Saúde do sistema e tela de agentes (leitura) | L | - | - | - | - | - | - | L | - |
| Pareceres: retorno, lições, aprovação | P | - | - | - | - | - | - | - | - |
| Exportação (CSV) | E | - | - | - | - | - | - | - | - |
| Registro de acessos LGPD (leitura) | L | - | - | - | - | - | - | - | - |

Pontos de atenção:

- `pessoas` aparece como papel mas não é citado em nenhuma constante de escrita fora do próprio setor: tem acesso mínimo (IMPLEMENTADO).
- `tecnologia` só tem leitura de saúde/agentes; pesquisa e setores abertos como os demais.
- Aprovação (P) comercial, políticas, alçadas, metas e impostos: só direção; "aprovação em nome do Fernando" por agentes ou MCP é proibida no código (`PROIBIDAS`, `ESCRITA` do MCP).
- Autoridade de aprovação da Biblioteca (alçadas) tem 9 itens com autoridade indefinida: DECISÃO DA VOICE (pendência de governança, não de código).

## 4. Matriz dos agentes (diretores de IA, MCP e identidade técnica)

| Ator | Identidade usada | Papel efetivo | Pode ler | Pode criar/alterar | Não pode |
|---|---|---|---|---|---|
| Agente reativo (parecer por evento, 9 diretores) | primeiro membro `papel=direcao` sem filtro de ativo (agentes.ts 234/271/311) | o SETOR do agente (correto: nunca o da direção) | ferramentas do próprio setor (`setores`/`papeis` de cada ferramenta); Biblioteca filtrada por setor (`registrosPermitidosAoSetor`) | grava `pareceres_agentes`, `ia_execucoes`, `alertas` do Radar | enviar, pagar, aprovar, alterar dado de negócio |
| Diretor respondendo pergunta (site) | membro que perguntou | papel dele | ferramentas do setor consultado + `ferramentasDeAcao` | em modo execução, ações pelas rotas da API com permissões dele (rascunhos, cadastros, tarefas) | enviar e-mail, pagar, aceitar orçamento, gerar pedido, política/meta/alçada |
| MCP remoto (ChatGPT/Claude) | dono do link (somente direção) | direção | tudo o que a direção lê pela API (`veos_ler` é GET) | escopo `completo`: cadastros e rascunhos; `consulta`: só leitura | enviar sem `confirmado`, pagar, aceitar orçamento, gerar pedido |
| MCP local (Claude Code) | sessão separada do próprio membro | papel dele; bloqueado se `exige_mfa` | idem API | idem API | idem |
| Entrevista (link para ChatGPT) | link com hash em `entrevista_links` | nenhum membro | só roteiro e respostas da entrevista | grava respostas da entrevista | nenhum dado do VEOS |

Registro de ator/solicitante/finalidade/campos autorizados (exigência do lote): HOJE parcial. `mcp_chamadas` (ferramenta, rota, ok, detalhe, 90 dias), `acessos_dados_pessoais` (usuário, recurso, ação), `ia_execucoes` (setor, provedor, passos com argumentos, origem), `membros_historico` (quem, o quê, motivo), `acoes_registro`. NÃO há campo "finalidade" nem lista de campos autorizados por chamada. IMPLEMENTADO parcial; lacuna L8.

## 5. Conferência de RLS, grants, funções e visões (consulta de 21/12/2026)

- Tabelas em `public`: 93, todas com RLS ligado.
- Políticas em `public`: 0. (Existem 2 em `cron`, do próprio agendador.) Em `storage`: 0.
- Privilégios de tabela: 84 das 93 tabelas têm SELECT/INSERT/UPDATE/DELETE concedidos a `anon` e `authenticated` (concessão padrão do Supabase). Sem política, o RLS nega tudo a esses papéis; os 9 restantes (`acoes_registro, email_eventos, entrevista_arquivos, entrevista_links, entrevista_respostas, integracoes_segredos, mcp_chamadas, mcp_links, pesquisa_cache`) já tiveram a concessão revogada.
- Funções em `public`: 106; 12 `SECURITY DEFINER`. Executáveis por `anon` e `authenticated`: 10 — `bib_trava`, `bib_tsv`, `numerar`, `recusar_alteracao`, `evento_cliente`, `evento_compra`, `evento_contrato_suporte`, `evento_email_problema`, `evento_orcamento_comercial`, `evento_pedido`. As 6 `evento_*` e as 3 de gatilho (`bib_trava`, `numerar`, `recusar_alteracao`) são funções de gatilho (não chamáveis por RPC por retornarem `trigger`; a confirmar tipo de retorno de cada uma). `bib_tsv` é auxiliar de texto, sem efeito colateral. As funções sensíveis (`membro_gerir`, `usuarios_teste`, `eh_usuario_teste`, ...) têm `revoke` na migração.
- Visões: `estoque_saldos` (`security_invoker=true`, sem grants a anon/authenticated) e `ia_uso_por_diretor` (sem `security_invoker`, executa como dono, mas sem grants a anon/authenticated). Nenhuma exposta ao navegador.
- Buckets: `anexos` (privado, 16 MB), `produtos` (privado, 5 MB, 296 arquivos), `vitrine` (PÚBLICO, 2 MB, 1 arquivo, por desenho: foto que vai no e-mail). Sem políticas em `storage.objects`: acesso só por URL assinada gerada pela API.

### Lacunas concretas

| ID | Lacuna | Gravidade | Correção proposta (não aplicada) |
|---|---|---|---|
| L1 | Concessões totais a `anon`/`authenticated` em 84 tabelas; a única barreira é "RLS sem políticas". Qualquer futuro `create policy` mal escrito, `disable row level security` ou nova tabela criada no Supabase com concessão padrão expõe dados. | Média (defesa em profundidade) | Migração `revoke all on all tables in schema public from anon, authenticated` + `alter default privileges` para novas tabelas; manter só o necessário (hoje nada). Validar em projeto isolado primeiro. |
| L2 | A API usa chave de serviço em tudo; um erro numa constante de papel dá acesso total ao dado. Não há RLS por linha como segunda barreira. | Média | Testes de matriz por papel (casos sintéticos) e, a médio prazo, políticas por linha para as tabelas sensíveis (finanças, pessoas, biblioteca restrita). |
| L3 | 10 funções de gatilho/auxiliares executáveis por `anon`/`authenticated` (migrações `20261221*` e anteriores sem `revoke`). | Baixa | `revoke execute on function ... from public, anon, authenticated` nelas. |
| L4 | Funções `agentes`, `ia-fila`, `zoho-sync`, `saude` acionáveis por quem tem a chave anon (pública no repositório e no site): gasto de cota de IA e carga no Zoho. | Média (custo) | Exigir segredo próprio no cabeçalho (comparado em tempo constante) além do JWT, ou `verify_jwt` com chave dedicada; registrar chamadas. |
| L5 | `agentes.ts` assume o primeiro `papel=direcao` sem `ativo` e sem ordem (22 candidatos; 20 inativos). | Média | Identidade técnica dedicada (membro "agente" ativo, sem MFA humano, sem acesso de tela) e `ativo=is.true`. |
| L6 | MCP remoto não consulta `exige_mfa` (por desenho: o link vale 7/30/90 dias sem MFA); quem tem MFA exigido ainda cria link e o link ignora o segundo fator. | Média (decisão BIB-0046) | Ver `MFA_E_RECUPERACAO.md`. |
| L7 | `exportar` e varreduras não separam teste de real; exportação leva nomes de clientes. | Média | Coluna de ambiente + filtro; registrar finalidade da exportação. |
| L8 | Sem campo de finalidade/solicitante/campos autorizados nos registros de acesso. | Baixa | Estender `acessos_dados_pessoais` (finalidade, solicitante, ator técnico). |
| L9 | `apps/web/js/config.js` afirma que a proteção real é "o RLS do banco"; na prática é "RLS negando tudo + API". Texto desatualizado. | Baixa | Corrigir o comentário (arquivo fora deste lote). |
| L10 | `ia_uso_por_diretor` sem `security_invoker`. | Baixa | `alter view ... set (security_invoker = true)`. |
| L11 | Backup/restauração não recria políticas, concessões nem agendamentos (vêm das migrações); a restauração deve reaplicar as migrações antes dos dados. | Informativa | Ver `PROCEDIMENTO_RESTAURACAO_ISOLADA.md`. |

## 6. Plano de validação da matriz (preparado, não executado)

1. Casos sintéticos por papel e rota: para cada linha da seção 3, uma chamada com um usuário de cada papel deve devolver 200 ou 403 conforme a tabela. Executar só em projeto isolado ou com usuários TESTE e só quando o Fernando pedir testes.
2. Consulta de conferência (SELECT agregado) para L1 e L3: `has_table_privilege` e `has_function_privilege` por papel, antes e depois da migração proposta.
3. Prova negativa de RLS: com a chave pública e um login válido, `GET /rest/v1/membros` deve devolver 0 linhas ou 401/403.

Estado de validação desta matriz: IMPLEMENTADO (leitura de código e consultas agregadas); NÃO VALIDADO por teste de papel.
