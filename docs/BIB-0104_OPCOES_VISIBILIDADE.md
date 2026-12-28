---
type: Segurança e backup
title: "Repositório público: achados e opções"
description: "Varredura do repositório público e opções de visibilidade (BIB-0104)."
tags: [github, privacidade]
---

# BIB-0104 e exposição do repositório público: achados e opções de visibilidade

Lote E, tarefa 4. Varredura somente leitura dos arquivos versionados (`git grep` nos 667 arquivos rastreados e no histórico de 157 commits). Nenhum valor sensível é reproduzido: só arquivo, linha e tipo. Nenhuma credencial foi testada ou usada.

## 1. Situação do incidente BIB-0104

- O que consta nos documentos (`docs/ESTADO_ATUAL.md`, `apps/web/js/data/pendencias_projeto.js` item CIO-13): o SITE PÚBLICO DA VOICE (repositório separado, publicado na Netlify) expunha uma chave de API de provedor de IA, a senha da área "Equipe Interna" e dados internos. Foi removido do código desse outro repositório. Este repositório (VEOS) não é o do site.
- Status: **INCIDENTE ABERTO** até existir comprovação do encerramento. Este documento NÃO afirma que o encerramento ocorreu. Para fechar, a direção deve registrar na Biblioteca (BIB-0104), com data e responsável: (a) que a chave exposta deixou de valer no provedor; (b) que a senha da área interna foi trocada; (c) que o site no ar deixou de servir os arquivos (conferência de URL, sem copiar o conteúdo); (d) que o histórico/cache do repositório do site foi tratado ou que se aceita o risco residual; (e) revisão de logs de uso do provedor no período de exposição. Evidências podem ficar em `docs/privado/` (ignorada pelo git).
- Este repositório não é o foco do incidente, mas é PÚBLICO e por isso entra na mesma revisão (seção 3).

## 2. O que a varredura procurou e encontrou

Padrões: JWT, chaves `sb_*`, `sk-ant-`, `sk-`, `AIza`, tokens GitHub, chaves Brevo, chaves privadas PEM, `gsk_`/`nvapi-`, tokens Zoho, URLs com segredo (`/functions/v1/mcp|entrevista|brevo/<segredo>`), CNPJ, CPF, telefones, e-mails, referência do projeto.

| Tipo | Resultado | Arquivos (linha) | Avaliação |
|---|---|---|---|
| JWT do Supabase | 1 único valor distinto em todo o histórico; decodificado só no campo `role`: `anon` | `apps/web/js/config.js:4`; migrações `20260930201000_zoho_agendamento.sql:12`, `20261006100000_ia_fila_retomada.sql:32`, `20261105100000_varredura_agendada.sql:8`, `20261221100000_agentes_reativos.sql:69,134` | Chave pública por desenho (já vai ao navegador). Não é segredo, mas permite chamar funções públicas (risco L4 da matriz) e fixa a referência do projeto. Nenhuma `service_role` encontrada no histórico. |
| Chave de API de IA (`sk-ant-`) | 1 ocorrência | `tests/online/e2e_entrevista.mjs:47` | É texto de TESTE para provar que a entrevista rejeita segredo (formato fictício, truncado no teste). Aceitável; trocar por montagem em tempo de execução evita alertas de scanners. |
| URL com segredo | 1 | `tests/telas/integracoes.js:12` | Fixture de tela com valor falso. |
| Chaves Google, GitHub, Brevo, PEM, Groq/NVIDIA, Zoho, `sb_*` | 0, nem no histórico | - | Limpo. |
| CNPJ da VOICE | presente em texto e telas | `apps/web/js/ui/views/proposta.js:180`, `fluxo.js:432`, `precificacao.js:101`, `domain/precificacao.js:105` e cópia em `supabase/functions/_shared/dominio/precificacao.js:106` | CNPJ de empresa é dado cadastral público (Receita), mas o comentário informa o regime tributário (optante pelo Simples até 31/12/2026). Baixa gravidade, decisão de exposição da VOICE. |
| CNPJ/CPF/telefone de exemplo | em testes e exemplos | `tests/web/operacao.test.mjs`, `tests/ia/texto.test.ts`, `tests/telas/fornecedores.js`, `apps/web/js/domain/capacidades.js:45` etc. | Parecem sintéticos (a confirmar um a um); sem indício de pessoa real. |
| E-mails | domínio `veos-teste.invalid` (28), `teste.invalid` (16) fictícios; `voiceambientesinteligentes.com` (11, endereço de remetente da empresa); contas pessoais `gmail.com` (18 ocorrências) e `hotmail.com` (4) | `docs/CONTINUIDADE.md:18`, `docs/ESTADO_ATUAL.md:29,35,39,43`, `docs/PROXIMA_SESSAO.md`, testes de Brevo/contatos | Contas pessoais do fundador aparecem em documentos de continuidade (conta que gerencia DNS, Apps Script e Brevo). É dado pessoal em repositório público e dá alvo a phishing/engenharia social. Recomenda-se substituir por "conta do Fernando" nos docs (fora deste lote) e manter o detalhe em `docs/privado/`. |
| Referência do projeto Supabase (`vkrw…`) | 12 arquivos | `apps/web/index.html`, `config.js`, `netlify.toml` (CSP), `package.json`, `scripts/online.mjs`, migrações, `docs/ESTADO_ATUAL.md`, `docs/PROXIMA_SESSAO.md` | Público por natureza (está no site). Anotado porque identifica o alvo de qualquer abuso das funções públicas. |
| Tamanho da senha do backup | 1 | `docs/DECISOES.md:32` | Informa que a senha tem 11 caracteres e que o arquivo é baixável. Reduz o espaço de busca de um ataque offline. Remover o número (fora deste lote). A senha em si não aparece. |
| Dados de negócio internos | regras de margem, alçada, ticket, políticas e conhecimento por setor | `apps/web/js/data/catalogo.js` (432 KB, publicado no Pages), `setores/*.json`, `setores/conhecimento/*`, `docs/*`, `apps/web/js/data/pendencias_projeto.js` (63 KB, publicado), manuais | Decisão vigente (30/09 e 01/10): o repositório continua público e as regras internas ficam visíveis, por escolha do Fernando. Nenhum saldo, extrato, cliente real ou dado bancário foi encontrado nesta varredura (conferência por padrões: valores "R$ 1.234,56" só em catálogo/regras e conhecimento). |
| Dados de clientes e fornecedores reais | Não encontrados por padrão; contagens de negócio (ex.: 173 orçamentos, 71 clientes) aparecem em `docs/ESTADO_ATUAL.md` | - | Números agregados. Não identificam pessoa, mas são informação estratégica pública. |
| Artefatos do backup | Backups cifrados saem como artefato do Actions por 90 dias, não no repositório | `.github/workflows/backup-semanal.yml` | Em repositório público, artefatos costumam ser acessíveis a usuários logados no GitHub (a confirmar na documentação do GitHub; não verificado aqui). Segurança depende só da senha (AES-256-GCM, scrypt). Ver `AUDITORIA_BACKUP.md`. |
| Segredos de pipeline | `SUPABASE_SERVICE_ROLE_KEY` e `BACKUP_SENHA` ficam em Secrets do Actions, usados por backup e testes online | workflows | Não aparecem no repositório. Em repositório público, workflows de pull requests de terceiros não recebem segredos por padrão; revisar a configuração de "fork pull request workflows" (a confirmar). |

Histórico: busca de chaves em todos os commits (`git rev-list --all`) não achou outro segredo além do já descrito. O que foi removido do site (outro repositório) não é visível aqui.

## 3. Opções de visibilidade

Decisão vigente a PRESERVAR: repositório público (DECISOES 30/09 e 01/10/2026, reafirma BIB-0018; "tornar privado continua recomendado"; GitHub Pages gratuito exige público). Nenhuma opção abaixo foi aplicada.

| Opção | Como | Impacto no site GitHub Pages | Custo/risco | Quando faz sentido |
|---|---|---|---|---|
| A. Manter público (vigente) com saneamento | Remover contas pessoais e a senha-comprimento dos docs; mover `docs/privado/`; trocar fixture `sk-ant-` por montagem em runtime; remover CNPJ/regime dos comentários se a VOICE quiser; manter varredura de segredos no CI | Nenhum: o site continua em `voiceambientesinteligentes.github.io/VEOS` | Regras de negócio e conhecimento seguem visíveis a concorrentes | Enquanto o plano gratuito for requisito e a direção aceitar a visibilidade |
| B. Tornar o repositório privado | Mudar visibilidade em Settings | O Pages para repositório privado depende do plano do GitHub (planos pagos); no plano gratuito o site sai do ar. Hospedagem alternativa: Netlify (créditos esgotados, por registro), Cloudflare Pages ou outra, com `dist/` pelo `build-web.mjs`. Atualizar `site_url`/redirects do Supabase Auth, CORS (`ORIGENS` em `api/index.ts`), `VEOS_PORTAL_URL`, `netlify.toml` e os workflows `publicar-site` e `testes` (verificação de `versao.txt`). Artefatos do Actions e do backup deixam de ser acessíveis a terceiros. | Custo do plano ou migração de hospedagem; troca de domínio exige reconfigurar links de login (link mágico) | Quando a direção priorizar sigilo das regras e dos artefatos de backup |
| C. Separar em dois repositórios | Público: só `apps/web` + build + testes de tela sem dados internos (site). Privado: `supabase/`, `setores/`, `docs/`, `scripts/` de operação, backups, testes online | Pages continua gratuito no repositório público do site. O build do site precisa do `catalogo.js` gerado (hoje contém regras e conhecimento dos setores): o catálogo público teria de ser reduzido ou o conhecimento servido só pela API autenticada | Maior trabalho: `scripts/gerar-catalogo.mjs` e a paridade `apps/web` x `_shared/dominio` assumem a mesma árvore; CI em dois lugares | Quando quiser manter site gratuito e esconder o motor |
| D. Público só do artefato (site) por Pages a partir de privado | Publicar `dist/` por ação de deploy para um repositório público "só-estático" | Pages gratuito, código-fonte privado; os arquivos publicados (JS) continuam legíveis no navegador | Mesmo conteúdo que hoje, por transparência do JS; só esconde histórico, docs e migrações | Intermediária entre A e B |
| E. Reduzir o que o site entrega | Servir `catalogo.js`/`pendencias_projeto.js` só após login (carregar via API) | Site vazio sem login; PWA e testes de tela precisam ajustar | Média complexidade; tira regras internas do JS público mesmo com repositório público | Complemento a A ou C |

Recomendação (opinião do Claude, não decisão): A imediatamente (saneamento barato, sem mudar o site) + E para retirar o conhecimento interno do JavaScript público; reavaliar B/C quando houver dado real de cliente no VEOS (a regra "nenhum dado real no repositório" já é a barreira atual). Responsável: Fernando. Impacto: A baixo; B/C alto (autenticação, CORS, hospedagem).

## 4. Revogação, acessos, logs e backups (itens do lote)

- Acessos e revogação: links MCP (`mcp_links`) e da entrevista (`entrevista_links`) são revogáveis e guardam só o hash; "Sair de todas as sessões" existe. A revogação de chaves de provedores externos (IA, Brevo, Zoho, GitHub, Supabase) é manual no painel de cada serviço; não há inventário versionado das chaves ativas (lacuna: criar lista de chaves, dono, data, onde está guardada, sem valores, em `docs/privado/`).
- Logs: `console.error` das funções pode conter trechos de mensagens do provedor (`servico()` limita a 500 caracteres de erro). Logs do Supabase não são versionados. Revisar retenção e conteúdo no painel (a confirmar).
- Backups: ver `AUDITORIA_BACKUP.md` (arquivo cifrado em Actions, 90 dias).

## 5. Não verificado

- Conteúdo do site público da VOICE e do repositório separado do incidente (fora deste repositório e sem URL conhecida aqui).
- Regras de acesso a artefatos do GitHub para repositórios públicos e configuração de workflows de forks.
- Se os CNPJ/CPF/telefones de testes são todos sintéticos.
