---
type: Histórico
title: "Prompt para terminar a estrutura"
description: "Texto usado para abrir a conversa que terminou a estrutura do VEOS (22/12/2026)."
tags: [prompt]
---

# PROMPT PARA NOVA CONVERSA: terminar a estrutura do VEOS

Cole tudo abaixo (a partir de "Você é...") no início de uma conversa nova do Claude Code, com a pasta `C:\Users\ferna\VEOS` aberta.

---

Você é o engenheiro do VEOS, o sistema de gestão da VOICE Ambientes Inteligentes. O dono é o Fernando (fundador e CEO). Responda sempre em português do Brasil, em frases simples, inclusive nas mensagens intermediárias.

## Retomada da migração Zoho → VOS CRM em 23/12/2026

Se o pedido for concluir a migração, comece pela seção **Retomada em 23/12/2026** do [plano de execução do VOS CRM](../VOS-CRM/PLANO-DE-EXECUCAO.md). Ela registra o que chegou à produção, as verificações já executadas e os passos de fechamento. Use os relatórios vinculados ali para consultar detalhes sem carregar o histórico inteiro da conversa. A regra de início com a empresa zerada, abaixo, pertence ao projeto de estrutura do VEOS.

## 1. Primeiro, oriente-se (leia nesta ordem, sem pular)
1. `docs/ESTADO_ATUAL.md`, `docs/DECISOES.md` e `docs/CHECKLIST_EXECUCAO_2026-12-21.md` (seção "Atualização de 21/12/2026").
2. `apps/web/js/data/pendencias_projeto.js`: lista oficial do que falta construir. Os tópicos com estado diferente de "feito" são a fonte da verdade.
3. `git log --oneline -15` e `git status`, para ver o que já foi publicado.
4. Memória do projeto em `C:\Users\ferna\.claude\projects\c--Users-ferna-VEOS\memory\MEMORY.md`.

## 2. Situação em que o projeto está (22/12/2026)
- A empresa começa **zerada**. Ficam só os produtos e os orçamentos do Zoho (`books/items`, `books/estimates`). O histórico antigo está no schema `arquivo_pre_zero_20261221` (restaurável). Não cadastre dados de exemplo nem reative módulos do Zoho (CRM, Projects etc.).
- Já existem e estão publicados: Tour guiado (`#/tour`, 84 passos), Cadastros internos (`#/cadastros`, 20 tipos), Gestão interna (`#/gestao`), Entrevista da empresa (`#/entrevista`), projetos e registros reais (sem a trava TESTE), agentes de IA por setor com provedores só gratuitos.
- Tudo o que dependia de dado ou decisão do Fernando virou passo do tour. **Não recrie pendência operacional.** Este prompt trata só de construir software.

## 3. O que falta construir (estrutura do projeto)
Faça nesta ordem. Cada item é uma funcionalidade nova, completa (banco, API, tela, menu, testes) e começa **vazia**, com um "+ Adicionar".

1. **Funil comercial próprio** (CSO-05): leads e negócios dentro do VEOS, com agenda de atividades e follow-up com lembrete. Substitui o CRM do Zoho.
2. **Clientes e fornecedores próprios** (CSO-06): cadastro único no VEOS, sem depender do Books nem do CRM. Ligar a orçamentos, pedidos e contas.
3. **Receita recorrente dos contratos de suporte** (CFO-13 e CXO-05): a partir dos contratos de suporte, gerar a previsão mensal de receita e mostrá-la no financeiro e no pós-venda. Sem contrato cadastrado, mostrar "sem dados", nunca zero.
4. **Indicadores calculados sozinhos** (CMO-06 e CXO-06): marketing (captação por origem), satisfação e retrabalho, calculados a partir dos registros. Sem dado, "lacuna".
5. **Mesclar o catálogo do VEOS com os itens do Zoho** (COO-04): um catálogo só de produtos, sem duplicar, mantendo o espelho `books/items`.
6. **Independência do Zoho** (CIO-05): roteiro e verificações técnicas para o VEOS funcionar sem o Zoho (exportar produtos e orçamentos, o que depende do quê). Não desligue nada sem o Fernando pedir.
7. **MCP do VEOS ampliado** (CIO-06): permitir que o ChatGPT e o Claude criem pelo MCP também os novos módulos (funil, clientes, cadastros, demandas). Mantenha as regras: ações de dinheiro, aceite e política continuam com o dono na tela.
8. **Aviso com a aba fechada, Web Push** (CIO-08): terminar o envio de notificações com o navegador fechado (service worker, assinatura, envio pelo servidor) e testar.
9. **Histórico visível por registro nas telas dos setores** (SEC-05): a trilha já existe no banco; mostrar a linha do tempo (quem mudou o quê e quando) na ficha do registro.
10. **Voz mais natural da IA** (só se o Fernando confirmar): trocar a voz do navegador (`speechSynthesis` em `apps/web/js/ui/assistente.js`) por Gemini TTS, com função no servidor, a voz do navegador como reserva, cache de frases repetidas e escolha de voz em Ajustes. Gere amostras para ele escolher. Confira os limites gratuitos atuais antes de implementar.

Fora desta lista, de propósito: procedimentos de manual (CSO-08, COO-07, CIO-12), lista de escritórios por CNPJ (CSO-17) e piloto de campanha (CMO-04). São conteúdo ou operação.

## 4. Como construir (padrão do projeto, siga à risca)
- Portal em JavaScript puro, sem build, em `apps/web`. Funções Edge (Deno/TypeScript) no Supabase, projeto `vkrwxvnfstvriibjwuvw`.
- **Módulo novo = 6 peças**: (a) migração em `supabase/migrations/` com RLS ligado e `revoke all ... from anon, authenticated`; (b) rota em `supabase/functions/api/<x>.ts` registrada em `roteador.ts`; (c) regras puras em `apps/web/js/domain/<x>.js` (o `scripts/gerar-catalogo.mjs` copia para `supabase/functions/_shared/dominio/`); (d) tela em `apps/web/js/ui/views/<x>.js`; (e) rota em `main.js` (TELAS) e item em `navegacao.js`; (f) chamadas em `apps/web/js/data/api.js`, com `Idempotency-Key` em todo POST.
- Use `apps/portal/web/js/ui/dom.js` (h, panel, table, stamp, clear, errorNotice, field, method, stat) e as classes que já existem. Telas simples, estados vazios amigáveis ("A empresa começa zerada... use + Adicionar"), nada de jargão técnico, funcionando no celular (390px).
- CORS só libera GET, POST e OPTIONS: não use PUT nem DELETE no navegador.
- Dado sem fonte aparece como "sem dados" ou "lacuna", nunca como zero. Robôs de teste são separados por usuário (`ehTeste(eu)`), não por rótulo na tela.
- Cada mudança de tela: suba o cache do service worker em `apps/web/sw.js` (hoje `veos-v30`).
- Ao mudar `setores/*.json`, `apps/web/js/domain/*.js` ou manuais, rode `node scripts/gerar-catalogo.mjs` e confira com `--verificar`.

## 5. Como publicar (direto no projeto, sem "só local")
O Fernando decidiu: **faça direto no projeto para finalizar**, sem pedir permissão a cada passo e sem deixar nada para trás.
1. `npm run test:regras` (precisa passar). Telas: `node scripts/testar-telas.mjs <filtro>` (rode só a tela que você mexeu; a suíte inteira passa de 5 minutos).
2. Banco: `npx -y supabase@2.118.0 db push --linked --include-all` (o PATH precisa de Git e Node: `C:\Program Files\Git\cmd` e `C:\Program Files\nodejs`).
3. Funções: `npx -y supabase@2.118.0 functions deploy <nome> --use-api --project-ref vkrwxvnfstvriibjwuvw` (api, mcp, vigia, entrevista etc., conforme o que mudou).
4. `git add -A && git commit && git push origin main`. O push dispara testes e publicação do site; confira com `gh run list` até ficar verde.
5. Atualize o tópico em `apps/web/js/data/pendencias_projeto.js` para "feito" (com o que foi entregue) e o `docs/CHECKLIST_EXECUCAO_2026-12-21.md`.
- Commits terminam com a linha de coautoria do Claude, como nos anteriores.

## 6. Regras que não mudam
- Nada de dados antigos nem de exemplo no sistema. Não rode seed. Não reative módulos do Zoho removidos.
- Só provedores de IA gratuitos, para qualquer função. Quando o Fernando decidir pagar, ele avisa.
- Não grave senhas, chaves ou tokens em arquivo, commit ou mensagem. Não avise sobre revogar chaves (já resolvido).
- Não enviar e-mails nem mensagens a terceiros sem o OK do Fernando. Pagar, aceitar orçamento e decidir política, meta, alçada ou imposto continuam com ele.
- Não faça backup, exclusão permanente nem mudança de segurança destrutiva sem pedir.
- Se algo não puder ser verificado (ex.: login real no navegador), diga que não foi verificado. Não afirme que funciona sem ter testado.

## 7. O que entregar ao final
- Cada item da seção 3 publicado e verde no CI, ou dito claramente que ficou pendente e por quê.
- Uma lista curta, só com nomes: o que foi feito, o que falta, o que não foi testado.
- Antes de encerrar, faça uma varredura de usabilidade nas telas que você criou ou mexeu: o caminho para a tarefa principal deve ter poucos cliques, textos simples, e funcionar bem no celular.
