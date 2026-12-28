---
type: Segurança e backup
title: "Restauração em projeto isolado"
description: "Passo a passo para testar a restauração do backup em um projeto separado. Preparado, ainda não executado."
tags: [backup, restauracao]
---

# Procedimento de restauração em projeto Supabase ISOLADO

Lote E, tarefa 6. É um PROCEDIMENTO PREPARADO, NÃO EXECUTADO. Nada aqui roda em produção; nenhum passo foi testado (AGUARDANDO TESTE). Base: `scripts/backup.mjs`, `scripts/restaurar-backup.mjs`, as 59 migrações, os workflows e `AUDITORIA_BACKUP.md`.

Princípio: o backup é só dados. A restauração reconstrói o ambiente por camadas: esquema (migrações) -> usuários -> dados -> arquivos -> configuração -> validação. Tudo em um projeto NOVO, sem saídas externas e sem agendamentos ativos, descartável ao fim.

## 0. Regras de segurança do ensaio

1. Projeto Supabase NOVO e separado (nome com sufixo `-restauracao`), nunca o de produção. Não reutilizar a chave `service_role` de produção. Guardar as chaves novas só no computador/cofre local, nunca no repositório.
2. Antes de qualquer carga, garantir que NADA pode sair: não definir segredos de e-mail (Brevo, Gmail/ponte), IA (Gemini, Mistral, OpenRouter, Groq, NVIDIA, OpenAI), Zoho, Web Push (VAPID) nem pesquisa. Sem esses segredos as funções ficam inertes ("sem motor de IA", "zoho não conectado", envio recusado).
3. Não criar nenhum job do `pg_cron` (ver passo 3). Não fazer deploy de `agentes`, `ia-fila`, `zoho-sync`, `saude`, `brevo`, `mcp`, `entrevista` no ensaio, ou fazê-lo só depois de sanear e com a lista de segredos vazia.
4. Dados reais restaurados são dados pessoais e financeiros: o disco que abrir o backup precisa ser criptografado; a pasta de trabalho fica FORA do repositório; ao final, apagar a pasta e o projeto.
5. Usuários do projeto isolado devem ter e-mails de teste (`@veos-teste.invalid`) ou ficar sem acesso de rede de login: ver passo 4.
6. Quem executa: Fernando (ou pessoa autorizada por ele). O Claude só prepara os comandos.

## 1. Pré-requisitos e inventário

- O arquivo `veos-backup-AAAA-MM-DD.veosbk` (artefato do Actions) e a `BACKUP_SENHA` (com a direção, nunca no repositório).
- Versão do repositório correspondente à data do backup (`git log` até a data; ou a mais recente, se o esquema só cresceu). A última migração aplicada é conhecida pelo nome do arquivo, não pelo backup (lacuna B4).
- Lista de segredos do servidor necessários à produção (inventário privado): `VEOS_CIFRA`, chaves de IA, Zoho (client id/secret), Brevo, VAPID, Google ponte etc. No ensaio NÃO se configura nenhum (regra 2), exceto `VEOS_CIFRA` se for testar leitura de `integracoes_segredos` (o valor de produção não deve ser copiado: no ensaio a tabela ficará ilegível por desenho).
- Supabase CLI fixado na versão do projeto (`supabase@2.118.0`).

## 2. Abrir o backup (máquina local, pasta temporária fora do repositório)

```
BACKUP_SENHA=<senha> node scripts/restaurar-backup.mjs <arquivo.veosbk> <pasta_temporaria>
```
Produz `tabelas/<nome>.json`, `arquivos/<bucket>/<caminho>` e `usuarios.json`. O script não toca no banco. Conferir a linha final de contagem (tabelas, arquivos, logins) e comparar com o log do backup (guardar as contagens em local seguro; o arquivo não as carrega, lacuna B4).

## 3. Criar o esquema (migrações) com agendamentos DESLIGADOS

1. Vincular o CLI ao projeto NOVO (nunca ao de produção). Conferir o `project-ref` duas vezes.
2. As migrações contêm `cron.schedule(...)` com a URL e a chave pública do projeto DE PRODUÇÃO (`20260930201000`, `20261006100000`, `20261105100000`, `20261221100000` e outras). Aplicá-las ao projeto novo criaria agendamentos que chamam as funções DE PRODUÇÃO. Portanto, antes de aplicar:
   - copiar as migrações para uma pasta de trabalho e remover/neutralizar os blocos `cron.schedule` e `net.http_*` (ou rodar um projeto em que `pg_cron`/`pg_net` não estejam habilitados), OU aplicar normalmente e imediatamente desagendar todos os jobs: `select cron.unschedule(jobname) from cron.job;` (conferir `select count(*) from cron.job` = 0).
   - Preferir a primeira forma: nunca deixar um agendamento apontando para produção, nem por um minuto.
3. Aplicar as 59 migrações em ordem. Se alguma depender de extensão não habilitada, habilitar `pg_cron`, `pg_net` e `pgcrypto` conforme o erro.
4. Conferir o esquema: contagem de tabelas em `public` (93) e visões (2); todas com RLS ligado; política zero em `public`; as funções sensíveis sem execução para `anon`/`authenticated` (consultas agregadas de `AUDITORIA`/matriz). Registrar.
5. Buckets: confirmar `anexos` (privado), `produtos` (privado), `vitrine` (público) e limites de tamanho conforme a produção (a configuração não vem do backup).

## 4. Usuários (Auth)

1. Os registros de `membros` e outras tabelas referenciam `auth.users(id)`. Criar os usuários ANTES de carregar dados, com o MESMO UUID (a API administrativa do Auth aceita informar `id` ao criar usuário; a confirmar na versão em uso).
2. Para o ensaio: criar com o e-mail do backup trocado por um endereço de teste (`<id>@veos-teste.invalid`) para que nenhum e-mail de login seja enviado a pessoas reais. Se for indispensável logar com a conta real, usar um endereço controlado e desabilitar SMTP/enviar o link manualmente (`generate_link`).
3. Não há senhas a restaurar (login por link). Fatores MFA não estão no backup: serão recadastrados (ver `MFA_E_RECUPERACAO.md`).
4. Conferir: número de usuários igual ao `usuarios.json` (hoje 38) e nenhum e-mail real habilitado para envio.

## 5. Carga dos dados (ordem de dependência)

Regras gerais: carregar com os gatilhos de usuário desativados (`set session_replication_role = replica;` na sessão de carga) para NÃO disparar `numerar()` (que reatribuiria códigos), os gatilhos de evento `evento_*` (que criariam eventos para os agentes) nem os bloqueios `recusar_alteracao`/`bib_trava` de tabelas append-only. Reativar (`origin`) ao final. Usar `OVERRIDING SYSTEM VALUE` em colunas `generated always as identity` (há tabelas assim em 29 migrações). Fazer a carga em UMA transação por grupo, com `on_conflict do nothing` somente para repetir cargas, nunca para ocultar erro.

Ordem sugerida (derive a ordem final de `pg_constraint` do projeto novo: `select conrelid::regclass, confrelid::regclass from pg_constraint where contype='f'`):

1. Cadastros-base sem dependência: `setores`, `diretores`, `plano_contas`, `documentos_canonicos`, `governanca_autoridades`/`alcadas`, `contas_bancarias`.
2. `membros` e histórico (depende de `auth.users`).
3. Cadastros: `clientes`, `fornecedores`, `produtos` e tabelas `produto_*`, `contatos_bloqueio`.
4. Biblioteca: `biblioteca_registros`, `_fontes`, `_vinculos`, `_pareceres`, `_historico`.
5. Comercial e fluxo (ADIADO-SEÇÃO-5; só carregar, sem operar): `comercial_orcamentos` e itens, `pedidos` e filhos, `parcelas`, `notas_fiscais`, `compras` e itens, `contas_pagar`, `estoque_*`.
6. Financeiro/caixa: `movimentos_bancarios`, `contas_recorrentes`, `financeiro_historico`.
7. Operação de agentes e IA: `eventos_negocio`, `pareceres_agentes`, `pareceres_feedback`, `licoes_agentes`, `perguntas_diretores`, `respostas_diretores`, `ia_execucoes`, `alertas`, `tarefas`, `registros` e histórico.
8. Zoho: `zoho_registros`, `zoho_sync`, `zoho_sync_log` (ou deixar vazio: é recriável do Zoho; no ensaio, manter vazio e documentar).
9. Segredos/integração: `integracoes_segredos` (ilegível sem a chave original: vazio é mais seguro), `mcp_links` e `entrevista_links` (NÃO restaurar no ensaio: evitam links válidos), `push_inscricoes` (NÃO restaurar: evita envio de push).
10. Visões não se carregam (são derivadas).

Depois da carga: `select setval(...)` das sequências de numeração (`cliente_codigo_seq`, `comercial_orcamento_numero_seq`, `pedido_numero_seq`, `compra_numero_seq`, `fornecedor_codigo_seq`, `produto_numero_seq`, `biblioteca_codigo_seq`, `plano_codigo_seq` e as `*_teste_seq`) para o maior código existente +1 (a numeração não está no backup). Reativar gatilhos. Rodar `analyze`.

## 6. Arquivos (Storage)

Subir cada arquivo de `arquivos/<bucket>/<caminho>` ao bucket e caminho originais usando a API de Storage do projeto NOVO. Conferir: contagem por bucket (hoje `produtos` 296, `vitrine` 1, `anexos` 0), soma de bytes (hoje 11.526.863) e amostra de SHA-256 de 10 arquivos contra o backup aberto. Lembrar da lacuna B1 (listagem limitada a 1.000): se o produto crescer, comparar também contra o `storage.objects` da produção (SELECT de contagem).

## 7. Configuração que não vem do backup

Reconfigurar no projeto novo apenas o necessário ao ensaio: URL do site e redirecionamentos do Auth (apontar para localhost ou para uma página de teste, nunca para o site de produção), TOTP habilitado, limites de taxa. Funções Edge: opcional; se publicadas para validar a API, publicar SEM segredos de saída (regra 2) e com `verify_jwt` conforme `config.toml`. Se a API ensaiada precisar da chave anon do novo projeto, apontar o `config.js` local (não versionar) para o projeto novo.

## 8. Validação (critérios de aceite do ensaio)

1. **Contagens:** para cada tabela, `count(*)` no projeto novo igual ao número do backup (log do `backup.mjs` guardado). Qualquer diferença é falha a explicar. Conferir também quantidades por estado nas tabelas principais (ex.: pedidos por `estado`), sem ler dados pessoais.
2. **Integridade referencial:** nenhuma violação de FK após reativar gatilhos (`set constraints all immediate`) e consultas de órfãos nas principais relações.
3. **Arquivos:** contagem, bytes e amostra de hash (passo 6).
4. **Acesso:** (a) com a chave pública e um login válido, a leitura direta das tabelas devolve vazio ou erro (RLS sem política); (b) com a API ensaiada, um usuário de cada papel acessa só o permitido (casos da matriz de acesso); (c) a direção entra, o `membros` ativo bate com a produção; (d) `/api/me` com `exige_mfa` já ligado reproduz o pedido de código.
5. **Segurança:** `select count(*) from cron.job` = 0 durante todo o ensaio; nenhum segredo de saída definido; nenhum e-mail enviado (verificar `mensagens_saida` e `email_eventos` sem aumento); nenhuma chamada saindo para Zoho, IA ou Brevo.
6. **Tempo (para o RTO):** cronometrar cada etapa (migrações, carga, arquivos, validação) e registrar o total.
7. **Dados de teste:** conferir que os relatórios reais excluem os registros de teste (ver `SEGURANCA_MAPA_LEITURAS_ESCRITAS.md`).

## 9. Retorno seguro (decisão de voltar a produção)

O ensaio NÃO substitui a produção. Se um dia for preciso restaurar de verdade:

1. Congelar escrita na produção (modo manutenção/rotas somente leitura; desativar agendamentos) e exportar um backup novo antes de mexer.
2. Subir o projeto restaurado paralelo; validar (passo 8); só então trocar a URL e a chave pública no site (`config.js`), os redirecionamentos do Auth, o CORS (`ORIGENS` em `api/index.ts`) e os segredos dos serviços. Revogar as chaves antigas se a causa foi vazamento.
3. Reconfigurar segredos, reconectar Zoho, Brevo e Gmail (ponte), recadastrar MFA, recriar os agendamentos com a URL e a chave do projeto restaurado, só depois de confirmar que os dados estão corretos.
4. Manter o projeto antigo intacto e somente leitura por um prazo definido até a direção confirmar.

Reversão do próprio ensaio: apagar o projeto isolado, a pasta temporária decifrada e os segredos temporários. Verificar que o arquivo `.veosbk` original permanece cifrado.

## 10. Registro da evidência do ensaio

Gravar em `docs/privado/` (fora do git): data, versão do repositório, arquivo de backup usado (nome e data, sem a senha), contagens por tabela (esperado x obtido), tempo por etapa, divergências, decisão. Para o público, apenas a conclusão: "ensaio feito em AAAA-MM-DD, RTO medido de X, divergências N".

Estado: procedimento IMPLEMENTADO como documento; execução AGUARDANDO TESTE e autorização do Fernando; RTO/RPO e segunda cópia: DECISÃO DA VOICE (proposta em `AUDITORIA_BACKUP.md`, seção 5).
