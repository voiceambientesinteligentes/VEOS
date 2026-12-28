---
type: Segurança e backup
title: "Mapa de leituras e escritas"
description: "Que parte do sistema lê e grava cada dado, e como TESTE fica separado do real."
tags: [dados, teste, isolamento]
---

# Mapa de leituras e escritas compartilhadas e do isolamento TESTE x real

Lote E (segurança, qualidade dos dados e continuidade), tarefa 1. Gerado em 21/12/2026 por leitura do código do ramo `trabalho/escopo-2026-12-21` e por consultas agregadas (só contagens) ao projeto Supabase vinculado. Nenhum código foi alterado e nenhum dado real foi lido.

Legenda de situação: IMPLEMENTADO (existe no código), VALIDADO (comprovado em ambiente; nada novo foi validado por este documento), AGUARDANDO TESTE, DECISÃO DA VOICE, BLOQUEADO, ADIADO-SEÇÃO-5 (fluxo congelado: só mapeado, sem proposta de mudança).

## 1. Resumo para a direção

1. Existe um único banco (produção). Os testes online do GitHub e os robôs gravam NESTE banco, com usuários `@veos-teste.invalid`. Não há ambiente de homologação separado: a separação "teste x real" é só lógica (um classificador), nunca física.
2. Há pelo menos cinco critérios diferentes de "o que é teste", que não coincidem entre si (seção 3). Onde o critério falha, a base real e a de teste se misturam sem aviso.
3. As ferramentas dos agentes (`_shared/ia/ferramentas.ts`) NÃO aplicam nenhum filtro de teste: leem tudo com a chave de serviço, apenas filtrando por setor/papel. Os pareceres, o painel de pendências e os indicadores dos agentes podem incluir dados de robôs.
4. Se o classificador falha, o código atual silenciosamente trata todos como "real" (ver 3.1): não há sinalização de indisponibilidade. A correção no núcleo compartilhado é uma implementação futura (descrita na seção 6), não feita aqui.

## 2. Como o acesso ao banco funciona hoje (fato verificado)

- Toda a API (`supabase/functions/api/*`), o MCP remoto (`mcp`), a entrevista, os agentes, as varreduras e a exportação falam com o banco pela função `servico()` em `_shared/banco.ts`, que usa SEMPRE a chave `service_role`. A chave de serviço ignora RLS. Portanto a autorização real está inteira no código TypeScript (papel do membro + constantes por rota), não no banco.
- Consulta ao banco em 21/12/2026: 93 tabelas em `public`, todas com RLS ligado e ZERO políticas (as 2 políticas existentes no banco são do esquema `cron`). Efeito: o navegador, mesmo com a chave pública (anon) e um login válido, não lê nem grava tabela alguma diretamente; só passa pela API. Isso é o desenho correto, mas é uma única barreira (ver matriz de acesso, lacunas L1 e L2).
- Autenticação: token do Supabase Auth validado em `/auth/v1/user` e cadastro ativo em `membros` (`api/index.ts`). O papel vem do banco, nunca do cliente.

## 3. Critérios de identificação de teste (e onde divergem)

| Critério | Onde está | Regra exata | Observação |
|---|---|---|---|
| E-mail do usuário (API) | `_shared/teste.ts` `ehTeste()` | e-mail termina em `@veos-teste.invalid` | Usado em quem está LOGADO. |
| Lista de usuários teste | `_shared/teste.ts` `idsTeste()` + RPC `usuarios_teste()` (migração `20261104120000`) | `auth.users.email like '%@veos-teste.invalid'` | Cache de 5 min por instância. |
| Usuário teste (SQL, numeração e gatilhos) | função `eh_usuario_teste(uuid)` (migração `20261104130000`) | `email like '%.invalid'`; usuário INEXISTENTE no Auth também conta como teste | Mais largo que os dois anteriores. |
| Série T | triggers `numerar()`; gatilhos de evento por prefixo | `CLI-T`, `ORV-T`, `PED-T`, `COM-T` para quem `eh_usuario_teste`; `evento_orcamento_comercial` e `evento_pedido` testam `numero not like 'ORV-T%'` / `'PED-T%'` | Depende do prefixo gravado na hora da criação; não é reclassificado depois. |
| Ambiente | coluna `ambiente` (enum `TESTE`/`PRODUCAO`) em `avisos, eventos, orcamentos, projetos, registros`; função `registrar_orcamento` e `salvar_registro` gravam o literal `'TESTE'`; regra `vigia.ts` recusa qualquer ambiente diferente de TESTE | Consulta: os 178 `registros` existentes têm `ambiente = TESTE`, todos criados por usuários teste. | O campo é fixo em TESTE por desenho do código: NÃO serve para separar. Quando houver registro real, ele também nascerá como `TESTE`. |
| Origem | colunas `origem` (clientes, tarefas, mensagens_saida, ia_execucoes etc.); cabeçalho `X-VEOS-Origem` (`mcp`, `ia:<pergunta>`, `tela`) | texto livre/enumerado | Informa canal, não ambiente. `ia_execucoes.origem` aceita `pergunta`, `evento`, `backtest`. |
| Por autor (`criado_por`) | `filtroAutor()` | `criado_por not.in.(ids teste)` para real, `in.(ids)` para robô | Linhas com `criado_por` nulo somem do filtro "real" (SQL `NOT IN` com NULL); consulta: 185 tarefas sem autor, 231 sem `registro_id`, 33 alertas sem registro. |

### 3.1 Divergências concretas encontradas

1. **Domínios diferentes.** Dos 38 usuários do Auth: 36 são `@veos-teste.invalid`, 37 terminam em `.invalid`, 1 é real. O usuário `.invalid` que não está no domínio `@veos-teste.invalid` existe (é um membro de direção inativo). Para `eh_usuario_teste()` ele é teste (numera em série T, não aciona agentes); para `ehTeste()`/`usuarios_teste()` ele é REAL (seus dados apareceriam para o usuário real). Hoje sem efeito prático porque está inativo e sem dados atribuídos nos itens conferidos, mas é a divergência exata que a regra "mais de um classificador" cria. IMPLEMENTADO, não validado quanto a corrigir.
2. **Falha silenciosa do classificador.** `idsTeste()` faz `.catch(() => null)` e, se a RPC falhar ou voltar vazia, `filtroAutor()` devolve `""` para o usuário real (vê TUDO, inclusive teste) e `criado_por=is.null` para o robô. `separarTeste()` (setores.ts) e `caixa_dados.ts` (`new Set(comTeste ? [] : await idsTeste())`) têm o mesmo comportamento. Não existe indicação de "classificador indisponível". Nenhum teste de falha foi encontrado para este caminho (a confirmar).
3. **Cache de 5 minutos.** Um usuário teste criado agora pode aparecer como real por até 5 minutos em instâncias que já tinham cache.
4. **Usuário inexistente = teste em SQL, real em TypeScript.** Id simulado nos testes de banco é teste só no SQL.
5. **MCP remoto e IA.** `mcp/index.ts` monta o membro com `email: "mcp-remoto"` (nunca teste). `membroDoPedido()` (`acoes_ia.ts`) usa `ia@veos` se o e-mail não puder ser lido do Auth, que também nunca é teste. Se um link MCP ou uma pergunta de robô for criado por um usuário teste, as ações passam como "real".
6. **Identidade técnica dos agentes.** `agentes.ts` linhas 234, 271 e 311 usam `membros?papel=eq.direcao&limit=1`, sem `ativo=is.true` e sem ordem. Consulta: existem 22 membros com papel de direção (2 ativos, 20 inativos, incluindo robôs). O agente pode assumir como `usuario` qualquer um deles; essa identidade grava `bib_consultar` e é usada como `usuario` do contexto. O código de papel usado nas ferramentas é o do setor do agente (correto), mas o `user_id` registrado em trilhas pode ser de um robô inativo. Recomenda-se uma identidade técnica própria (ver doc de matriz de acesso).
7. **Agentes sem filtro de teste.** Nenhuma das ferramentas de `ferramentas.ts` chama `filtroAutor` nem `idsTeste`. Exemplos: `pendencias_e_agenda` conta todas as tarefas e alertas (consulta de contagem: 397 tarefas no total, 211 de robôs; 185 sem autor); `pedido_operacional`, `orcamento_do_veos`, `cliente_novo`, `contratos_de_suporte`, `equipe_e_horas` leem por número/código sem separar. Quem passa um número `ORV-T00001` recebe dado de robô. O gatilho de evento evita criar eventos para teste (`eh_usuario_teste`/prefixo T), mas uma pergunta direta ou uma ferramenta de visão geral mistura os dois.
8. **Eventos e pareceres.** Consulta: 4 eventos e 10 pareceres existem; nenhum é de robô pelo critério de autor (as tabelas não têm coluna de ambiente nem de autor). Os pareceres do dia 21/12 11h09 (série de teste citada na auditoria) não são distinguíveis por coluna: só pelo número do orçamento (`ORV-T…`) dentro de `dados`. Não há propagação de `ambiente` nem `origem` para `eventos_negocio`, `pareceres_agentes`, `alertas` e indicadores derivados.
9. **Exportação e varreduras.** `GET /sistema/exportar/*` (direção) não separa teste; as varreduras da função `saude` (`varrer`, `vigiarFluxo`, `vigiarCaixa`, `vigiarCadencias`, `vigiarAgenda`, `vigiarSaude`) rodam com a chave de serviço sobre todos os dados.
10. **Testes online usam produção.** `.github/workflows/testes.yml` usa o segredo `SUPABASE_SERVICE_ROLE_KEY` para criar usuários e gravar registros de teste no banco real. Ao terminar, os usuários ficam inativos (e2e_sistema) mas os dados permanecem.

## 4. Mapa por canal: tabelas tocadas, papel exigido, uso de service role e filtro de teste

Todas as linhas usam service role (seção 2). A coluna "Filtro de teste" diz se o código separa teste de real. "Papel" cita as constantes do código (`direcao`, `financas`, `vendas`, `operacoes`, `marketing`, `posvenda`, `secretaria`, `pessoas`, `tecnologia`).

### 4.1 API (`supabase/functions/api/*`)

| Rota (arquivo) | Tabelas principais | Papel exigido | Filtro de teste |
|---|---|---|---|
| `/me`, `/setores`, `/painel` (roteador) | membros, setores, diretores, RPC `painel_executivo` | qualquer membro; painel: direção, finanças | painel: não |
| `/orcamentos` (roteador) | `orcamentos`, `avisos`, RPC `registrar_orcamento` | qualquer membro | não; grava sempre `ambiente=TESTE` (orçamento sintético do Vigia) |
| `/radar /setor /registros /tarefas /alertas` (setores.ts) | registros, tarefas, alertas, varreduras, membros, registros_historico | `podeVer` (finanças só direção e finanças; pessoas só direção e pessoas; demais abertos a todos os papéis) | sim: `separarTeste` (falha silenciosa, 3.1) e `filtroAutor` |
| `/projetos` (financeiro.ts) | projetos, RPC | direção, finanças | código do projeto deve conter `TESTE` (regra) |
| `/caixa` (caixa.ts) | contas_bancarias, movimentos_bancarios, contas_pagar, contas_recorrentes, plano_contas, financeiro_historico | direção, finanças | parcial: semanas usa `ehTeste` |
| `/cfo` (cfo.ts) | formulario_respostas, produtos, zoho_registros, produto_* | direção, finanças | não |
| `/comercial` (comercial.ts) | clientes, comercial_orcamentos(+itens), pedidos, mensagens_saida, tarefas, registros, contatos_bloqueio, zoho_registros | VER: direção, finanças, vendas, marketing, posvenda; CADASTRAR: direção, vendas, finanças, marketing, posvenda; ciclo do orçamento: direção, vendas, finanças | sim (`filtroAutor`, `ehTeste`) — ADIADO-SEÇÃO-5 |
| `/compras /fornecedores` (compras.ts) | compras, compra_itens, fornecedores, contas_pagar, parcelas | VER: direção, operações, finanças; escrita: operações ou finanças conforme a rota | sim — ADIADO-SEÇÃO-5 |
| `/fluxo` (fluxo.ts) | pedidos(+itens, anexos, horas), parcelas, notas_fiscais, estoque, comercial_orcamentos | VER: direção, vendas, operações, finanças; escrita por subconjunto | parcial (`filtroAutor` só em alguns GET) — ADIADO-SEÇÃO-5 |
| `/produtos` (produtos.ts) | produtos, produto_fontes, produto_precos_historico, cadastro_pendente | VER: direção, vendas, operações, finanças (+ marketing, posvenda, secretaria no catálogo base); custo: direção, finanças, operações; preço de venda e exclusão: direção | não — ADIADO-SEÇÃO-5 |
| `/contratos` (contratos.ts) | contratos_suporte, contrato_cobrancas | ver: direção, finanças, posvenda, vendas; editar: direção, finanças, posvenda; receber: direção, finanças | sim — ADIADO-SEÇÃO-5 |
| `/zoho` (zoho.ts) | zoho_registros, zoho_sync(_log), integracoes, oauth_estados | por produto Zoho (mapa `ACESSO`); conectar/desconectar: direção | não (espelho do Zoho real) |
| `/biblioteca` (biblioteca.ts) | biblioteca_registros, _fontes, _pareceres, _vinculos, _historico, governanca_*, tarefas | RPC `bib_pode_ver` por registro; criar/decidir conforme autoridade | não |
| `/plano` (plano.ts) | plano_itens, plano_historico, membros | ver por área acessível; criar/editar/aprovar: direção | não |
| `/mensagens /resumo /push` (notificacoes.ts) | mensagens_saida, push_inscricoes, registros, clientes, tarefas, contatos_bloqueio | setores acessíveis; enviar: direção, setor da mensagem ou autor; prospecção: quem vê Vendas | sim (`filtroAutor`, `ehTeste` para não enviar de verdade) |
| `/pesquisa /email /agenda` (acoes.ts) | integracoes_segredos, acoes_registro, contatos_bloqueio, mensagens_saida | pesquisa: qualquer papel (limite por hora); caixa de e-mail: direção; agenda: direção e secretaria; configurar conectores: direção | `ehTeste` simula envio/evento |
| `/diretores` (diretores.ts) | perguntas_diretores, respostas_diretores, ia_execucoes | autor ou setor acessível; direção vê tudo; gravar resposta: direção | `filtroAutor` na lista |
| `/entrevista` (entrevista.ts) | entrevista_respostas, entrevista_links | direção | não |
| `/mcp-remoto` (mcp_remoto.ts) | mcp_links, mcp_chamadas, membros_historico | direção | não |
| `/sistema` (sistema.ts) | membros(+histórico), Auth admin, acessos_dados_pessoais, eventos_negocio, pareceres_agentes, licoes_agentes, governanca_autoridades; exportação | saúde e agentes (leitura): direção, tecnologia; todo o resto: direção | não |
| `/conta` (conta.ts) | Auth admin, membros_historico | qualquer membro sem `exige_mfa` (MCP local) | não |

### 4.2 Funções Edge fora da API

| Função | Autenticação | Dados tocados | Observações de isolamento |
|---|---|---|---|
| `mcp` (MCP remoto) | segredo no caminho (hash em `mcp_links`), sem JWT (`verify_jwt=false`); só papel direção; escopo `consulta` ou `completo` | as mesmas rotas da API | Atua como o dono do link; `email: "mcp-remoto"` (nunca teste); NÃO verifica `exige_mfa`; registra cada chamada em `mcp_chamadas`. |
| `entrevista` | segredo no caminho (hash em `entrevista_links`), sem JWT | `entrevista_respostas` | Só roteiro e respostas da entrevista. |
| `brevo` | segredo guardado cifrado, comparado em tempo constante | `email_eventos` | Corpo é dado externo. |
| `zoho` (retorno OAuth) | `state` de uso único com 10 min | `oauth_estados`, `integracoes` | Redireciona ao portal. |
| `agentes`, `ia-fila`, `zoho-sync`, `saude` | JWT padrão do gateway (as chamadas do agendador usam a chave anon pública, que é a mesma do site) | eventos, filas, Zoho, sentinelas | Qualquer portador da chave anon pública pode acionar essas funções; elas limitam frequência (zoho-sync 90 s, saude 10 min) mas `agentes` e `ia-fila` consomem cotas de IA. `agentes` aceita `backtest` só com `role=service_role`. Risco: abuso de custo/cota, não vazamento. |
| `vigia` | pública (`CORS *`), cálculo puro | nenhuma | Aceita só `ambiente=TESTE`. |

### 4.3 Funções agendadas no banco (pg_cron, 11 ativas)

`veos-agentes` (a cada minuto), `veos-ia-fila` (5 min), `veos-zoho-sync` (2 min), `veos-saude-varredura` e `veos-saude-sistema` (10 min), `veos-recorrentes`, `veos-contratos-cobrancas` (diárias), e limpezas (`veos-limpa-cron`, `veos-limpa-email-eventos`, `veos-limpa-mcp`, `veos-limpa-pesquisa`). Chamam as funções acima com a chave anon. Para um projeto isolado de restauração: desativar todas (ver `PROCEDIMENTO_RESTAURACAO_ISOLADA.md`).

### 4.4 Agentes e IA (`_shared/ia/*`)

- Ferramentas de LEITURA (`ferramentas.ts`): chave de serviço; controle por `papeis`/`setores` da ferramenta e `ctx.papel` (no evento, o papel é o SETOR do agente; na pergunta, o papel de quem perguntou). Sem filtro de teste (3.1, item 7).
- Ferramentas de AÇÃO (`acoes_ia.ts`): reutilizam as rotas da API como o membro que pediu (permissões da tela). Proibidas à IA: enviar, pagar, aceitar, responder pergunta, manual, precedentes.
- Gravação: `ia_execucoes`, `pareceres_agentes`, `alertas`, `tarefas`, `mensagens_saida` (rascunho), registros e clientes via API.

### 4.5 Exportação

`/sistema/exportar/<conjunto>` (somente direção): pedidos, itens, parcelas, notas, estoque, movimentos, compras, itens de compra, contas a pagar, biblioteca. Até 10.000 linhas, registra `acessos_dados_pessoais` com ação `exportacao`. Os conjuntos trazem nomes de clientes e fornecedores. Sem filtro de teste e sem coluna de ambiente.

## 5. Onde o isolamento depende de um classificador que pode falhar

1. `idsTeste()` (RPC `usuarios_teste`): falha ou lista vazia = tudo "real" (3.1-2).
2. Divergência `ehTeste` x `eh_usuario_teste` x `usuarios_teste` (3.1-1).
3. Prefixo de série T como critério de gatilho: um orçamento criado por teste mas numerado antes da migração, ou renomeado, acorda diretores.
4. `criado_por` nulo (185 tarefas, 33 alertas sem registro) fica fora de qualquer lado.
5. MCP remoto, IA e agentes passam como "real" por construção (3.1-5, 3.1-7).
6. Tabelas sem coluna de autor/ambiente (`eventos_negocio`, `pareceres_agentes`, `alertas`, `ia_execucoes`) não têm como ser classificadas depois, só por `dados`/número.

## 6. Propostas de correção do núcleo (para o Fernando implementar; nada foi alterado aqui)

1. `teste.ts`: `idsTeste()` deve LANÇAR (ou devolver `{indisponivel: true}`) em vez de `[]`; `filtroAutor()` deve devolver um filtro que não casa nada ou levantar 503 "classificação de teste indisponível". Mostrar o aviso na tela.
2. Uma única regra: usar a função SQL `eh_usuario_teste()` também em `usuarios_teste()` (mesmo sufixo `.invalid`) e em `ehTeste()` (`/\.invalid$/i`), ou o contrário, mas os três iguais. Tratar `email` nulo.
3. Coluna `ambiente`/`origem` real: `producao | demonstracao | homologacao | simulacao` em eventos, tarefas, pareceres, alertas e indicadores derivados, preenchida por gatilho a partir do autor; relatório de inconsistências (SELECT) e simulação de reconciliação sem UPDATE em massa. Sem renumerar nem apagar histórico.
4. Ferramentas dos agentes: aplicar o filtro "só real" no contexto de qualquer agente que não seja de teste, e exigir marca explícita `simulacao` para o backtest.
5. Identidade técnica própria dos agentes (um membro "agente" sem papel de direção humana; ou ao menos `ativo=is.true` e `order=criado_em`) em `agentes.ts`.
6. Mover os testes online para um projeto Supabase separado (a decisão de custo/estrutura é da VOICE).

## 7. O que NÃO foi verificado

- Não foi lido nenhum dado de negócio; as contagens acima vieram de SELECT agregado. Não foi aberta nenhuma linha de cliente, orçamento ou parecer.
- Não há teste automatizado deste documento: nenhum teste foi executado (regra do lote).
- Rotas de escrita de `fluxo.ts`, `comercial.ts` e `compras.ts` foram apenas lidas por constantes de papel (ADIADO-SEÇÃO-5).
- O comportamento de `NOT IN` com `criado_por` nulo no PostgREST é inferência da semântica SQL (a confirmar em consulta controlada).
