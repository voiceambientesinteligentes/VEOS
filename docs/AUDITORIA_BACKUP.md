---
type: Segurança e backup
title: "Auditoria do backup semanal"
description: "O que o backup guarda, o que não guarda e os riscos."
tags: [backup]
---

# Auditoria do backup semanal

Lote E, tarefa 5. Arquivos lidos: `.github/workflows/backup-semanal.yml`, `scripts/backup.mjs`, `scripts/restaurar-backup.mjs`, `scripts/lib/cofre.mjs`, `supabase/config.toml`, migrações e contagens agregadas do projeto vinculado (21/12/2026). **Nenhum backup foi gerado, nenhuma restauração foi executada, nenhum arquivo `.veosbk` foi aberto.**

## 1. Resumo

O backup é um EXTRATOR de dados (tabelas, arquivos e lista de logins), cifrado, semanal. Ele NÃO reconstrói o banco sozinho: o `restaurar-backup.mjs` só decifra e grava arquivos JSON em uma pasta local; não conecta ao banco, não recria esquema, políticas, funções, gatilhos, agendamentos, segredos nem usuários (confirmado no código: o script só usa `fs`). A restauração é manual, tabela a tabela, a partir das migrações do repositório (ver `PROCEDIMENTO_RESTAURACAO_ISOLADA.md`). Estado: IMPLEMENTADO; restauração completa NUNCA VALIDADA (consta como "backup com anexos" não validado em `ESTADO_ATUAL.md`). AGUARDANDO TESTE.

## 2. O que o backup cobre

| Item | Como é feito | Observação |
|---|---|---|
| Tabelas e visões do esquema `public` | Descobertas pela descrição OpenAPI do PostgREST (`/rest/v1/`); cada uma lida com `select=*`, página de 1.000 linhas, `order` por chave primária | Hoje: 93 tabelas + 2 visões (as visões também são salvas como dados; ao restaurar, pular visões `estoque_saldos` e `ia_uso_por_diretor`). Só tabelas expostas ao PostgREST entram: o que estiver em outros esquemas (`auth`, `storage`, `cron`) não entra. |
| Exclusões | `integracoes` e `oauth_estados` (tokens e estados temporários) | `integracoes_segredos` NÃO está na lista de exclusão: entram os segredos CIFRADOS de Gmail, Brevo e pesquisa. Sem a chave `VEOS_CIFRA` (segredo do servidor, fora do backup) eles não abrem; é preciso reconectar. O comentário do script diz "tokens de integração ficam fora": ajustar a documentação ou excluir também `integracoes_segredos` (decisão do Fernando). `mcp_links` e `entrevista_links` (hashes) e `push_inscricoes` (endpoints) também entram. |
| Arquivos do Storage | Lista os buckets e cada objeto; baixa e grava em base64 dentro do JSON | Hoje: 297 objetos, cerca de 11,5 MB (bucket `produtos` 296, `vitrine` 1, `anexos` 0). |
| Usuários | `GET /auth/v1/admin/users?per_page=1000` | Salva só `id`, e-mail, data de criação e último acesso. NÃO salva fatores MFA, identidades, metadados, estado de bloqueio/banimento, telefone nem configurações. Sem senhas (o login é por link). |
| Criptografia | gzip + AES-256-GCM, chave derivada por scrypt (N=2^15) da senha `BACKUP_SENHA` (mínimo 10 caracteres) | A força depende da senha. A decisão de 01/10 reduziu o mínimo de 16 para 10 (registrada); o tamanho da senha aparece em `docs/DECISOES.md` (ver `BIB-0104_OPCOES_VISIBILIDADE.md`). |
| Retenção e local | Artefato do GitHub Actions por 90 dias, semanal (domingo 06:00 UTC) | Mesma conta/provedor do código; não é uma cópia independente. |

## 3. Achados (riscos e lacunas)

| ID | Achado | Gravidade | Detalhe e sugestão (não implementada) |
|---|---|---|---|
| B1 | **Listagem de arquivos limitada a 1.000 objetos por pasta, sem paginação.** `listar()` envia `limit: 1000, offset: 0` fixos. Se uma pasta passar de 1.000 itens, o excedente simplesmente não entra no backup e nada avisa. | Alta (perda silenciosa) | Paginar (`offset += 1000` até vir menos que o limite) e comparar a contagem com `storage.objects` (SELECT count) no fim; falhar se divergir. Hoje o bucket `produtos` tem 296: margem ainda existe, mas cresce com o catálogo. |
| B2 | **Limite de volume de 300 MB sobre o conteúdo bruto**, sem contar o base64 (+33%) nem as tabelas. Tudo é montado em memória em um único JSON e um único buffer cifrado. | Média | Estourar o limite derruba o job (erro explícito, o que é bom), mas o backup deixa de existir. Limite de memória do runner e tamanho máximo de string do Node podem ser atingidos antes. Sugerir: um arquivo por bucket/tabela grande, ou fluxo (streaming), e alerta em 70% do limite. Hoje o volume é pequeno (11,5 MB de arquivos). |
| B3 | **Paginação de tabelas por offset**, página 1.000, depende de o limite de linhas do PostgREST (`max_rows`) ser >= 1.000. No `config.toml` local é 1.000 (o valor do projeto remoto NÃO foi verificado). Se fosse menor, `lote.length < PAGINA` encerraria cedo e truncaria sem erro. | Média | Conferir `max_rows` remoto; comparar a contagem de cada tabela (`Prefer: count=exact`) com as linhas lidas. Tabelas sem chave primária não têm `order` estável e podem pular/duplicar linhas se houver escrita durante a leitura. |
| B4 | **Sem manifesto de integridade.** O arquivo não leva contagem por tabela, hash por tabela, versão do esquema nem a última migração aplicada. O log imprime contagens, mas elas não vão ao arquivo. | Média | Gravar `manifesto` dentro do JSON (contagens, hash SHA-256 por tabela, lista de migrações) e conferir na restauração. |
| B5 | **Consistência entre tabelas.** As leituras são feitas em momentos diferentes, sem transação única; com agendamentos ativos (Zoho a cada 2 min, agentes a cada minuto) o instantâneo pode ficar inconsistente entre tabelas relacionadas. | Média | Rodar o backup em horário calmo (domingo 03:00 BRT, já é) e, se possível, exportar por `pg_dump`/PITR do Supabase (plano pago) em vez de API. |
| B6 | **Usuários sem paginação e sem MFA/estado.** `per_page=1000` sem laço: acima de 1.000 usuários ele trunca. Hoje são 38. Fatores MFA e bloqueios não existem no backup; após restaurar, a direção precisa recadastrar o MFA e reaplicar desativações. | Média | Paginar; registrar estado de banimento. |
| B7 | **Não entram:** esquema (tabelas, colunas, constraints, índices), gatilhos, funções SQL, políticas RLS, concessões, visões, sequências (contadores de `CLI-`, `ORV-`, `PED-`, `COM-` e de série T), extensões (`pg_cron`, `pg_net`), agendamentos (11 jobs), configuração de buckets (público/privado, limites), configuração do Auth (URL do site, redirecionamentos, MFA), funções Edge (código no repositório), e todos os SEGREDOS do servidor (`VEOS_CIFRA`, chaves de IA, Zoho, Brevo, VAPID, `SUPABASE_*`). | Alta para continuidade | Tudo isso precisa ser reconfigurado separadamente. O esquema, as políticas, as funções e os agendamentos vêm das 59 migrações em `supabase/migrations` (versionadas). Os segredos e a configuração do Auth e dos buckets precisam de inventário próprio, FORA do repositório (cofre da direção). |
| B8 | **Falha silenciosa de agendamento.** GitHub desativa workflows agendados depois de 60 dias sem atividade em repositório público (a confirmar na documentação do GitHub). Não há aviso de "backup não rodou em N dias" além do e-mail de falha padrão do Actions. | Média | Verificação independente: o painel de saúde deve mostrar a data do último backup bem-sucedido. |
| B9 | **Concentração de segredo.** A chave `service_role` fica em Secrets do GitHub para backup e testes online; uma falha ali dá acesso total. | Média | Chave dedicada para o backup (somente leitura) quando possível; revisar quem tem acesso aos Secrets. |
| B10 | **Segunda cópia inexistente.** Só há o artefato do Actions (90 dias). | Alta (continuidade) | Ver proposta na seção 5. |
| B11 | **Restauração em arquivo claro.** `restaurar-backup.mjs` grava tabelas e arquivos DECIFRADOS na pasta indicada, sem proteção. | Média | Usar pasta em disco criptografado, apagar depois; nunca dentro do repositório (a pasta `backup/` não está no `.gitignore`: o `.gitignore` atual não lista `backup/`, a confirmar e adicionar). |
| B12 | **Escrita de anexos:** `seguro()` normaliza caminhos e bloqueia `..` (bom), mas no Windows caminhos com unidade ou nomes reservados não são tratados. | Baixa | Validar nomes antes de gravar. |
| B13 | **Dados em tabelas duplicadas pelo Zoho.** O espelho (`zoho_registros`, 36 módulos) pode ser reconstruído do Zoho; o backup inclui tudo, aumentando volume e exposição. | Informativa | Considerar excluir `zoho_registros` do backup (recriável) e documentar. |

## 4. Confirmação sobre o extrator

- O código de restauração só chama `decifrar`, `mkdirSync` e `writeFileSync`. Não há `fetch`, cliente de banco nem execução de SQL.
- O arquivo contém dados, não DDL. Portanto, "restaurar" exige: (1) criar projeto novo; (2) aplicar migrações; (3) carregar dados nas tabelas na ordem certa; (4) recriar usuários e subir arquivos; (5) reconfigurar segredos, Auth, buckets e agendamentos. Ver o procedimento.

## 5. Proposta para a direção (RTO, RPO, retenção, segunda cópia) — DECISÃO DA VOICE

Hoje (fato): RPO efetivo até 7 dias (mais o que o Zoho permite reconstruir); RTO não medido (restauração nunca ensaiada).

Proposta (opinião do Claude; responsável: Fernando; impacto: custo e disciplina operacional):

| Parâmetro | Hoje | Proposta |
|---|---|---|
| RPO (perda tolerável) | até 7 dias | até 24 horas para dados transacionais (backup diário); avaliar PITR do plano pago quando houver movimento financeiro real |
| RTO (tempo para voltar) | não medido | até 8 horas úteis para recuperar login, leitura e cadastros; medir no primeiro ensaio e ajustar |
| Retenção | 90 dias de artefatos semanais | 14 diários + 12 semanais + 12 mensais, em armazenamento próprio |
| Segunda cópia independente | não existe | Cópia cifrada em provedor e conta DIFERENTES do GitHub e do Supabase (ex.: armazenamento de objetos de outro fornecedor ou disco da direção), com chave de cifragem separada da senha atual; teste de abertura trimestral |
| Ensaio de restauração | nunca | Trimestral em projeto isolado, com registro de tempo e contagens |
| Inventário de segredos | inexistente | Documento privado (fora do repositório) com o que reconfigurar e quem pode |
| Aviso de falha | e-mail do Actions | Alerta no painel de saúde se o último backup tiver mais de 8 dias (ou 36 h quando for diário) |

Custos de qualquer serviço adicional dependem da escolha da VOICE; nenhum foi contratado nem estimado aqui.

## 6. O que não foi verificado

- `max_rows` do projeto remoto; permissões reais dos Secrets; existência e idade do último artefato; se o último backup abre com a senha.
- Tamanho real do JSON (tabelas) hoje: só foram contados arquivos do Storage.
- Regras de acesso a artefatos de repositório público no GitHub.
