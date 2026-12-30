---
type: Situação
title: "Próxima sessão"
description: "Ponto de partida de cada retomada, o que falta no programa e como rodar. Ler as primeiras seções; as de baixo são históricas."
tags: [retomada, pendencias]
---

# Próxima sessão — ponto de partida (atualizado em 28/12/2026)

Este arquivo trata só do **PROGRAMA** (o VEOS: telas, servidor, banco, IA, integrações).
Situação em 23/12: os 9 setores passaram por duas varreduras com funcionários TESTE e por uma fiscalização técnica;
tudo o que apareceu foi corrigido e publicado (ver docs/ESTADO_ATUAL.md, seção 23/12). O VEOS começa a operar em 24/12.

**Pedidos de melhoria agora chegam em tecnologia@, guardados no VEOS e fora do Gmail** (ver ESTADO_ATUAL; recebimento provado em 25/12). Quando ele disser "veja os pedidos", rodar `node scripts/mcp/vigia-pedidos.mjs --uma-vez`, não procurar no Gmail. O Fernando não quer vigia ligado sozinho (25/12): conferir a fila quando ele chamar. A rotina na nuvem `trig_01X6sV5NArmAaEeCeQ5rpgRf` está desligada e procurava os pedidos no Gmail: se um dia for ligada, trocar para ler a caixa nova.


## 25/12/2026 (noite) — Desenho novo do painel

- Regras, peças e como criar uma tela: `docs/DESENHO.md`. O que mudou: ESTADO_ATUAL, primeira seção.
- **Falta ver com ele**: o modo voz com o microfone e a voz dele (aqui a fala foi simulada) e a opinião dele depois de usar.
- 26/12/2026: a resposta chega calada, com o botão "Ouvir" e voz natural (cota grátis por dia: ver "Voz" em `docs/ARQUITETURA.md`). A habilidade da IA veio em 28/12 (ver ESTADO_ATUAL).
- Se ele pedir para voltar atrás em alguma parte, cada peça é um arquivo (`docs/DESENHO.md` tem a tabela); o desenho anterior está no commit `fc5c340`.

## 25/12/2026 (fim da sessão) — Claude no claude.ai usando o VEOS: PROVADO

- Conector "veos conector" criado pelo Fernando em claude.ai/plugins → Adicionar → conector personalizado (Sem login, link do MCP com acesso completo). Aparece em "+" → Plugins → Conectores, ligado.
- Teste real (conversa comum, 25/12): o Claude chamou `veos_saude`, `veos_playbook` (pesquisa_de_mercado) e `veos_mercado` e respondeu "Itajaí: 107 escritórios de arquitetura (CNPJ ativo, atividade principal; Receita 12/2026), 203 com atividade secundária, autônomos fora (fonte CAU/BR não consultada)". O `veos_saude` mostra o Zoho como não conectado: esperado (o Zoho sai de uso; não é erro).
- NÃO testado: o projeto fixado "VEOS" do claude.ai (tipo Claude Code, página bloqueada para a extensão do Chrome); ligar o conector lá é com o Fernando.
- Chaves: Muse (Meta) e claude.ai entram pelo link secreto do MCP; Claude Code usa o login da assinatura; o Gemini do painel usa chave grátis do Google. Nenhuma serve para o painel chamar o Claude: isso exige a chave de API paga da Anthropic.
- DECISÃO PENDENTE (Fernando): fazer o painel NÃO responder com Gemini e encaminhar tudo ao Claude. Opções: (1) fila `claude-code` já existente (manual, responde quando ele me chama); (2) vigia no PC que chama o Claude Code sozinho pela assinatura (a montar; PC ligado, gasta limite do Max); (3) chave de API da Anthropic como provedor em `CATALOGO_IA` (instantâneo, pago por uso). Recomendado: 2.
- Pendente menor: tirar o Zoho do alerta de `veos_saude`; desligar os conectores Zoho do claude.ai (na conta dele); conferir se tudo do Zoho (negócios, histórico, orçamentos) está no VEOS antes de cancelar (só os 254 clientes estão confirmados).
- Entrevista: ainda faltam margem de lucro mensal desejada, tarifa boleto/cartão, alíquotas efetivas, RBT12, despesas fixas/vencimentos, serviços do plano de suporte. Dados sensíveis (CNPJ, telefones, retiradas pessoais): ficam no banco; o repositório é PÚBLICO, ele ainda não respondeu se quer subir tudo mesmo assim.

## RETOMAR AQUI — quando o Fernando disser que conectou o celular

Objetivo: ler a Alexa da casa **INS-00002** e vincular com a central, que já está guardada. Seguir a skill `backup-alexa-home-assistant`.

1. Ver a tela do celular: Vincular ao Celular, ou AnyDesk/TeamViewer com o número que ele passar. Em 25/12 nenhum dos três tinha o celular; os recentes do AnyDesk parecem computadores: não conectar neles.
2. Ler qual conta está na Alexa, dizer a ele e confirmar que é a dessa casa.
3. Copiar tudo até o fim (rotinas, aparelhos, cenas, grupos, alto-falantes, Echos, skills), gravando a cada parte.
4. Achar o par de cada aparelho com a central, uma linha por tecla.
5. **Só leitura, sem nenhum teste**: há pessoas no imóvel. O que só se confirma ligando fica `provavel`.
6. Falta ainda nessa casa: completar 23 itens da central lidos só em resumo e anexar o arquivo da central (775 MB, acima do limite da nuvem: fica na central ou na bancada). Os achados da central estão na própria ficha.

## 25/12/2026 — Cadastro completo do cliente e backup da casa: NO AR

Nada a publicar (ver ESTADO_ATUAL). Falta, com o Fernando:
1. INS-00001: ler o lado do Home Assistant/Smart Life e achar o par dos aparelhos. O lado da Alexa já está guardado na aba Backup.
2. Skill e instruções no claude.ai: ele mandou desconsiderar em 25/12. Não cobrar.
3. Nunca foi feita uma troca de conta de verdade: o roteiro foi testado só com dados TESTE.

## 25/12/2026 — Pedidos por e-mail: NO AR

Nada a publicar. Falta:
1. DEM-00011 (esperando): guardar as contas antigas da Alexa na ficha dos clientes. A lista está com o Muse; desde 28/12 ele tem `veos_importar_contas_clientes` para mandar e recebeu o recado. Quando ela chegar, encerrar com `vigia-pedidos.mjs --encerrar`.
2. O muse mandar os 161 escritórios por `veos_guardar_mercado` (até 200 por vez).
3. INS-00001: achar o par de cada nome da Alexa na central (51 `sem_par`) e os ajustes de cada Echo.
4. Cerca de metade dos clientes veio sem telefone porque o Zoho não tinha. O relatório está no computador do Fernando, fora do repositório.

## 24/12/2026 — Instalações e tela inicial de conversa: NO AR

Nada a publicar. Falta, com o Fernando:
1. Fechar e reabrir a bancada (`ABRIR-BANCADA.cmd`): a que está aberta é a versão antiga, que não conversa com o VEOS.
2. Primeira casa de verdade: Home Assistant, Zigbee, Echo, restauração de backup e voz no celular ainda não foram testados com equipamento.
Durante a sessão, deixe `node scripts/mcp/vigia-pedidos.mjs --ate-chegar` em segundo plano: espera sem gastar token e termina quando chega pedido (não use o Monitor, que vence a cada 30 minutos). Todo começo de sessão: `node scripts/mcp/vigia-pedidos.mjs --uma-vez` mostra TUDO o que está aberto (funções novas, o que outra sessão começou e não terminou, o que espera algo, e-mails de tecnologia@ e os PROTOCOLOS que faltam); pesquisar na documentação oficial e responder com `veos_responder_protocolo` (nunca inventar). Função nova publicada: `node scripts/mcp/vigia-pedidos.mjs --encerrar <id> "evidência"`. Fila vazia em 24/12 (DEM-00007 e DEM-00008 atendidas). A rotina na nuvem que lê o Gmail está desligada até 29/12/2026.
O fluxo `publicar-site` não dispara quando só mudam testes, docs ou servidor: `gh workflow run publicar-site`.
`docs/entrega-painel-residencial/README.md`, `painel-anterior/`, o mp4 e `sistema/painel-residencial.png` NÃO vão ao repositório público (citam ou mostram clientes).

## PROMPT DA PRÓXIMA SESSÃO (23/12/2026, noite) — encerrar o Workspace e o que ficou faltando

```
Você é o Claude Code no projeto VEOS (VOICE Executive Operating System) da VOICE Ambientes Inteligentes.
O Fernando é o fundador e CEO. Atue como engenheiro de software sênior, de produto e UX, com autonomia técnica
total (editar, publicar, commit e push sem pedir a cada passo). Escreva ao Fernando SEMPRE em português do
Brasil, simples e direto, inclusive nas mensagens entre uma ação e outra. REGRA DO FERNANDO (23/12): respostas
curtas e diretas; a IA do VEOS não mostra quem responde nem recusa por setor/segurança (ele é o dono).

Leia, nesta ordem: docs/PROXIMA_SESSAO.md (este), docs/ESTADO_ATUAL.md (topo: seções de 23/12, "Cloudflare",
"Busca inteligente", "Alexa por cliente" e "Manual do dono"), docs/MANUAL_DO_DONO.md e a memória do projeto.

NOTA: o backup do Google Takeout (contato@ e voice@), o cancelamento do Workspace e o Squarespace estão sendo tratados
na conversa anterior (o Fernando a manteve aberta). NÃO mexa nisso aqui. O e-mail do domínio está na CLOUDFLARE (catch-all
para o Gmail da VOICE; não ligar o proxy nos CNAMEs).

FAZER:
1. VEOS MCP não está configurado nesta máquina ("MCP sem acesso"): Minha conta → Acesso do Claude Code →
   node scripts/mcp/veos-mcp.mjs --configurar <código> (só o Fernando gera o código).
2. NÃO TESTADO ainda (dizer isto ao Fernando): voz no celular real; aviso push num aparelho real com o VEOS
   fechado; conexão real no ChatGPT/Claude pelo link do MCP remoto; envio real de e-mail pela caixa de saída;
   clicar em Aprovar/Devolver no Hoje do site publicado; o código real da Amazon chegando num endereço de cliente.
(fazer se sobrar tempo, sem perguntar) PENDÊNCIAS TÉCNICAS PEQUENAS: alerta de NR vencida (ligar treinamento ao colaborador); Saúde do sistema não
   mostrar erro do módulo do Zoho desligado; importação do CRM: negócio perdido sem motivo vira "motivo não
   informado no Zoho"; teste de duas sessões ao mesmo tempo do produto_criar (tests/banco/produto_criar.sql).
PROPOSTAS (não feitas): botão Aprovar direto no Hoje; resumo diário por aviso/e-mail às 8h; frases prontas
   fixas no Hoje; "Pedir resposta à IA" na Gestão de e-mail testado de ponta a ponta.

REGRAS (não negociáveis): nada de dados de exemplo nem seed; só IA gratuita; não gravar senhas, chaves ou
tokens em arquivo, commit ou mensagem; não avisar sobre revogar chaves; não enviar e-mail a terceiros sem o
OK do Fernando (clique em Enviar ou "confirmo"); decisões de política (RBT12, RT no estorno, crédito com
fornecedor) não ficar lembrando; dado faltando/errado vira AVISO, não trava; NUNCA git add -A; VOS-CRM/,
supabase/functions/veos-crm/ e veos-crm-corte/ são de outro trabalho (nunca commitar); docs/PROMPT_PENDENCIAS_ESTRUTURA.md
mudou sem ser desta sessão (não commitar sem checar). CORS só GET/POST/OPTIONS; Idempotency-Key em todo POST
que cria; tabela nova com RLS. Cadastros em sites: usar o Chrome do Fernando (já logado), fechar as abas que
abrir, nunca digitar senha. Mexeu em setores/*.json ou apps/web/js/domain/*.js: node scripts/gerar-catalogo.mjs.
Mudou tela: subir o cache em apps/web/sw.js (hoje veos-v42). Manual do dono: editar apps/web/js/data/manual_dono.js
e rodar node scripts/gerar-manual-dono.mjs. O workflow publicar-site NÃO dispara quando só tests/ ou docs/ mudam:
use gh workflow run publicar-site. Funções: npx -y supabase@2.118.0 functions deploy <api|mcp|ia-fila|agentes|saude|...>
--use-api --project-ref vkrwxvnfstvriibjwuvw (mcp com --no-verify-jwt). Testes: npm run test:regras (388) ·
node scripts/testar-telas.mjs [filtro] (264, leva ~10 min) · node scripts/online.mjs tests/online/<x>.mjs.
Commits terminam com: Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
```

---

## Prompt anterior (mantido como histórico)


```
Você é o Claude Code no projeto VEOS (VOICE Executive Operating System) da VOICE Ambientes
Inteligentes. O Fernando é o fundador e CEO. Atue como engenheiro de software sênior, de produto e
UX, com autonomia técnica total (editar, publicar, commit e push sem pedir a cada passo). Escreva ao
Fernando SEMPRE em português do Brasil, simples e direto, inclusive nas mensagens entre uma ação e outra.

OBJETIVO DESTA SESSÃO: "Como o Fernando controla e pede as coisas no VEOS."
O VEOS está pronto e começa a operar em 24/12/2026. Uma só pessoa (o Fernando, com a secretaria)
faz a gestão de todos os setores, e os diretores-agentes de cada setor existem para ajudar nisso.
Quero sair desta sessão com:
1. Um MAPA de todos os jeitos de o Fernando comandar o VEOS, conferido no código e no site publicado:
   tela Hoje (o que fazer agora), Alertas e tarefas, fila "Aguardando a direção" (aprovar/devolver
   orçamento), IA VEOS por texto e por voz (pedido que começa com verbo executa: "Cadastre…",
   "Prepare…", "Ache…"), Perguntar aos diretores, chat flutuante, avisos no celular (Web Push),
   ChatGPT/Claude pelo link do MCP remoto, Caixa de saída (nada sai sem o OK dele), Biblioteca
   (decisões e políticas), Painel do dono. Para cada um: para que serve, como pedir, exemplos de
   frases, o que a IA faz sozinha e o que sempre volta para ele confirmar.
2. Um teste de ponta a ponta de cada jeito, como se fosse o Fernando (robô TESTE da direção,
   @veos-teste.invalid, que fica inativo no fim): pedido → o que o VEOS fez → onde ele vê o resultado.
   Diga o que foi testado e o que NÃO foi (ex.: voz no celular real, push num aparelho real).
3. Corrigir na hora o que falhar ou estiver confuso nesse caminho (um problema por vez), e propor o
   que falta para o comando ficar simples (ex.: atalhos no Hoje, frases prontas, resumo diário).
4. Um "Manual do dono — como comandar o VEOS" de uma página, dentro do próprio VEOS (tela no menu
   Hoje ou Ajustes, também boa no celular) e em docs/MANUAL_DO_DONO.md.

COMEÇO:
- Leia, nesta ordem: docs/PROXIMA_SESSAO.md (este), docs/ESTADO_ATUAL.md (topo = mais recente),
  docs/CONTINUIDADE.md, docs/DECISOES.md e docs/SETORES_ESQUEMA.md.
- Repositório C:\Users\ferna\VEOS (GitHub voiceambientesinteligentes/VEOS; o site publica sozinho no
  GitHub Pages a cada push na main: https://voiceambientesinteligentes.github.io/VEOS/).
  Supabase: projeto vkrwxvnfstvriibjwuvw (CLI já logada: npx -y supabase@2.118.0 ...).
  Banco: npx -y supabase@2.118.0 db push --linked --include-all --yes
  Funções: npx -y supabase@2.118.0 functions deploy <api|saude|mcp|agentes|ia-fila|vigia|zoho-sync|zoho|entrevista|brevo> --use-api --project-ref vkrwxvnfstvriibjwuvw
  Testes: npm run test:regras · node scripts/testar-telas.mjs [filtro] · node scripts/online.mjs tests/online/<x>.mjs
  Mexeu em setores/*.json ou apps/web/js/domain/*.js: node scripts/gerar-catalogo.mjs.
  Mudou tela: suba o cache em apps/web/sw.js (hoje veos-v31). Manual do dono: edite apps/web/js/data/manual_dono.js e rode node scripts/gerar-manual-dono.mjs.

REGRAS (não negociáveis):
- Nada de dados antigos nem de exemplo no sistema. Não rode seed. Não reative módulos do Zoho removidos.
- Só provedores de IA gratuitos, para qualquer função.
- Não grave senhas, chaves ou tokens em arquivo, commit ou mensagem (o link secreto do MCP remoto
  nunca vai para arquivo). Não avise sobre revogar chaves (já resolvido).
- Não envie e-mails nem mensagens a terceiros sem o OK do Fernando. Pagar, aceitar orçamento e decidir
  política, meta, alçada ou imposto continuam com ele.
- Não faça backup, exclusão permanente nem mudança de segurança destrutiva sem pedir.
- Se algo não puder ser verificado, diga que não foi verificado. Não afirme que funciona sem testar.
- NUNCA git add -A. VOS-CRM/, supabase/functions/veos-crm/ e supabase/functions/veos-crm-corte/ são de
  outro trabalho: nunca commitar nem publicar.
- CORS só GET/POST/OPTIONS; Idempotency-Key em todo POST que cria; tabela nova com RLS e
  revoke all ... from anon, authenticated; robôs de teste separados dos dados reais (_shared/teste.ts).
- Decisões do Fernando de 23/12: dado faltando ou errado (custo, custo-hora 0, canal, baixa com valor
  diferente) vira AVISO visível, não trava; a secretaria lê todos os setores. Não fique lembrando as
  confirmações de política em aberto (RBT12, RT no estorno, crédito com fornecedor, palavras "lucr").
- Cadastros em sites: use o Chrome dele, já logado (Claude in Chrome), sem clicar em avisos de
  notificação do Chrome; feche as abas que abrir.
- Commits terminam com: Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

PENDÊNCIAS TÉCNICAS PEQUENAS (fazer se sobrar tempo, sem perguntar):
- Alerta de NR vencida da equipe de campo (ligar o treinamento ao colaborador por código; o de ASO já existe).
- Saúde do sistema: não mostrar erro de módulo do Zoho desligado de propósito.
- Importação do CRM: negócio "perdido" sem motivo vira "motivo não informado no Zoho".
- Rodar o teste de duas sessões ao mesmo tempo do produto_criar (tests/banco/produto_criar.sql, com rollback).
```

## Estado em 23/12/2026 (resumo para quem chega)
- Commits do dia: 601160e e b3496c6 (1ª varredura), fbb2496 (2ª varredura + fiscalização), 0ec821d (decisões do
  Fernando: aviso em vez de trava, baixa com valor diferente, secretaria lê tudo), 4099898 (documentos).
- Testes em 23/12: regras 381/381, telas 258/258, online todos OK (inclui e2e_alcada_orcamento e e2e_isolamento,
  agora no CI), navegador no CI OK (uma falha por tempo esgotado, passou ao repetir).
- Ponte do Google na versão 3 (Gmail + agenda com remarcar e cancelar), publicada e conferida em 23/12.
- O que é do Fernando no dia a dia (não é programa): convidar as pessoas reais em Ajustes → Usuários, cadastrar
  fornecedores e custos reais, alíquotas reais no Formulário do CFO quando o contador passar.


## Como rodar (histórico de 12/11; os comandos atuais estão no prompt acima)
- **Regra do Fernando (11/11):** testes só quando ele pedir ("testa"), cobrindo tudo o que acumulou. Ao editar, basta conferir que os módulos do servidor carregam (Bun, abaixo).
- Prévia de e-mail sem enviar: script com `montarEmail` (`apps/web/js/domain/email_visual.js`) gravando um .html na pasta de rascunho e foto com o Chrome em modo invisível (`chrome --headless=new --user-data-dir=<pasta própria> --screenshot=<arquivo> --window-size=680,1600 file:///...`): não mexe no Chrome do Fernando.
- Testes de regras e domínio: `npm test` (gera/confere o catálogo e roda 160 testes + 155 Python + 20 JS).
- Catálogo e cópia do domínio para o servidor: `node scripts/gerar-catalogo.mjs` (rode sempre que mexer em `setores/*.json` ou `apps/web/js/domain/*.js`; o `npm test` falha com "Desatualizado" se esquecer).
- Telas com dados simulados (Edge headless, 1366 px e 390 px): `node scripts/testar-telas.mjs [filtro]` (184 telas em 04/11). Cada página lista os casos em `<!-- casos: ... -->`.
- Banco: `npx -y supabase@2.118.0 db push --linked --yes` (migrations) e `npx -y supabase@2.118.0 db query --linked -f tests/banco/<arquivo>.sql`. Ensaiar migration antes: junte migration + teste num arquivo com `begin; ... rollback;` e rode o db query.
- Funções: `npx -y supabase@2.118.0 functions deploy <api|saude|ia-fila|mcp|zoho|zoho-sync|vigia> --use-api --project-ref vkrwxvnfstvriibjwuvw` (as funções `mcp`, `entrevista` e `brevo` vão com `--no-verify-jwt`; `mcp` e `ia-fila` carregam o roteador da `api`: publique as três juntas quando mexer na API; mexeu em `_shared/brevo.ts` ou em `domain/brevo.js`/`email_visual.js`, publique também `saude` e `brevo`).
- Testes online contra o sistema real (robôs `@veos-teste.invalid`, ficam inativos no fim): `node scripts/online.mjs tests/online/<e2e_api|e2e_financeiro|e2e_setores|e2e_sistema|e2e_mcp|e2e_ia|e2e_caixa|e2e_operacao>.mjs`.
- IA que executa: `e2e_ia_executa.mjs` (pesquisa, contatos, rascunho + parceiro, envio simulado, travas; não gasta IA; manual por enquanto) e `uso_ia_executa.mjs ["pedido"] [setor]` (pedido real à IA; gasta cota gratuita; descarta os rascunhos no fim).
- Carregar os módulos do servidor sem o Deno (pega import errado/sintaxe): o Node não aceita "parameter properties" de `zoho_sync.ts`; use o Bun que vem no G4 OS (`%LOCALAPPDATA%\Programs\G4 OS\resources\vendor\bun\bun.exe`) com `globalThis.Deno = { env: { get: () => "" }, serve: () => {} }`.
- No navegador (precisa do Playwright, que não fica instalado): `$env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD="1"; npm install --no-save --no-package-lock playwright` e então `navegador.mjs` (77 telas do site publicado), `uso_orcamento.mjs` (montador de ponta a ponta), `uso_ia.mjs` (IA real) e `fotos.mjs "#/rota"` (fotos para revisar o visual; `VEOS_FOTOS`, `VEOS_FOTO_INTEIRA=1`, `VEOS_SITE` para o publicado).
- Comandos com muitas aspas: escreva um script na pasta de rascunho e execute. `Remove-Item` no mesmo comando que cita "C:\Program Files" é bloqueado: apague em comando separado.

## Onde está tudo
- Site: https://voiceambientesinteligentes.github.io/VEOS/ — código em `apps/web` (JavaScript puro, sem React/Tailwind/build; CSP só do próprio site). Estilos do portal em `apps/portal/web/css` + `apps/web/css` (o visual novo está em `tema.css`, carregado por último).
- Menu e abas: `apps/web/js/data/navegacao.js` (9 áreas; alimenta também a busca Ctrl+K). Página inicial `#/hoje`.
- Servidor: Edge Function `api` (`supabase/functions/api/*.ts`), `saude` (vigias a cada 10 min), `ia-fila` (motor de IA a cada 5 min), `zoho-sync` (a cada 2 min). Domínio compartilhado copiado para `supabase/functions/_shared/dominio/`.
- IA dos diretores: `supabase/functions/_shared/ia/` (motor com fallback gratuito Gemini → Mistral → OpenRouter → Groq; hoje responde a Mistral `ministral-14b`). Contexto da empresa em `apps/web/js/domain/empresa.js` (cliente principal = arquiteto). Assistente do site: `apps/web/js/ui/assistente.js` (chat flutuante + tela IA VEOS).
- E-mail: caixa de saída e envio em `api/notificacoes.ts`; por onde sai e limites em `_shared/envio_email.ts`; Brevo em `_shared/brevo.ts` (avisos: função `brevo` + `_shared/brevo_eventos.ts`); visual em `domain/email_visual.js` (três estilos; logotipos `apps/web/email/logo-*.png`); fotos públicas de produto em `_shared/vitrine.ts` (bucket `vitrine`); respostas pelo Gmail em `_shared/email_vigia.ts` (ponte: `domain/ponte_google.js`).
- Robôs de teste: dados criados por `@veos-teste.invalid` não aparecem para usuários reais (`_shared/teste.ts`); numeração real (CLI/ORV/PED/COM) começa do 1 e teste usa série T.
- Regra de custo zero da IA: nenhuma conta de IA pode ter cartão; quando a cota gratuita acaba, o provedor recusa e o motor passa ao próximo (detalhes em ESTADO_ATUAL, 07/10).

## O que já existe (resumo de 04/11)
Setores vivos (9) com registros, regras vivas e Radar · Estrutura da empresa (organograma, agenda de cada cargo, atividade → ferramenta) · Operação comercial do zero (clientes, montador de orçamento com preço pela Política V1, PDF, enviado/aceito/recusado, pedido gerado do orçamento, retomada dos orçamentos antigos do Zoho, contato rápido, prospecção, calendário do Instagram, Começar a operar) · Pedidos → estoque → parcelas → NF → recebimento, compras e contas a pagar · Financeiro do CFO (caixa por extrato OFX, 13 semanas, DRE, indicadores, preço dos produtos, formulário com valores estimados marcados) · Biblioteca e governança · Zoho espelhado e editável · Diretores com IA em formato de conversa (continuação no mesmo fio, conferência de valores e percentuais) · IA VEOS por voz/texto ligada aos diretores e chat flutuante com avisos · Novo design (menu por áreas, Hoje, celular) · Usuários, MFA, LGPD, backup, exportação, MCP `veos`, PWA · IA que executa (10/11) · E-mail pela Brevo como contato@ com o visual da VOICE e avisos de entregue/aberto/voltou/spam, Gmail para respostas, caixa e agenda (11–12/11).

## Estado em 12/11 — e-mail profissional (Brevo e Gmail conectados)
O e-mail confirmado pelo Fernando sai pela **Brevo como contato@voiceambientesinteligentes.com** (domínio autenticado com
marca `em`, DKIM/DMARC ok; plano grátis 300/dia; avisos de entregue/aberto/clique/voltou/spam pela função `brevo`, já
vistos ao vivo) com o **visual da VOICE** (`domain/email_visual.js`: logotipo, cartão de produto com foto, botão do
WhatsApp, assinatura, rodapé com sair) e até 3 produtos do catálogo com foto (`produtos` no preparar_email,
`veos_buscar_produtos`, bucket público `vitrine`). O Gmail (ponte v2) acha as respostas, lê a caixa e a agenda e pode
enviar (só texto). Teste real em 12/11: e-mail avulso com o PRD-0125 entregue no Hotmail do Fernando em 10 s.
Próximos (programa), nesta ordem:
1. Saber do Fernando onde o teste caiu (Pendências CIO-19). Se foi no Lixo: olhar os registros do envio na Brevo e
   decidir com ele (aquecer o domínio devagar, pedir respostas, ou prospectar pelo Gmail/Workspace).
2. **FEITO em 12/11 (não testado ao vivo)** — rótulo "IA · ação" quando o pedido era para fazer algo (chat/IA VEOS e
   Perguntar aos diretores) e limpeza do itálico `*...*` em `limparMarkdown`; SW `veos-v5`; funções ia-fila, api e mcp publicadas.
3. HTML também pelo Gmail: ponte v3 (`htmlBody` no `enviar` de `domain/ponte_google.js`); exige colar o código novo
   no Apps Script (o Fernando ou o Claude no Chrome dele).
4. Prévia "ver como o cliente vê" na Caixa de saída e no cartão da IA (a CSP do site não aceita estilo inline: usar
   imagem gerada ou janela própria).
5. Respostas para contato@: hoje o Reply-To é o Gmail (o VEOS lê lá). Opção: o contato@ (Workspace) encaminhar para o
   Gmail, ou a ponte rodar na conta do Workspace.
6. Ver ao vivo a primeira resposta real virando tarefa "Responder" e o "SAIR" bloqueando.
7. Bateria de testes completa quando o Fernando pedir (novos testes de 12/11: email_visual, brevo, comandos, mcp).
8. Lista da Brevo para newsletter dos parceiros que aceitaram (LGPD), se o Fernando quiser.

## Estado em 10/11 (noite) — IA que executa
A IA do VEOS (chat, IA VEOS e MCP do ChatGPT/Claude) agora EXECUTA pedidos em todos os setores: pesquisa na web
(Parallel, grátis), acha empresas e o contato público, cadastra em qualquer setor, cria tarefas, prepara e-mails e
ENVIA pelo Gmail da VOICE depois da confirmação do Fernando (decisão de 10/11). Ver ESTADO_ATUAL (topo).
**Falta o Fernando:** conectar o Gmail (Integrações → E-mail e agenda; pendência CIO-15) e fazer a primeira prospecção (CSO-19).
**Sem teste completo desde 09/11** (só os testes rápidos do que é novo: e2e_ia_executa 18/18, uso_ia_executa 2/2).

### IA que executa — próximos (programa)
1. Envio real pela Brevo testado (11 e 12/11). Falta: envio pelo Gmail, resposta real virando tarefa "Responder", "SAIR" bloqueando, agenda.
2. Anexos no e-mail (caderno técnico em PDF guardado no Storage; a ponte anexa) — hoje a IA oferece mandar depois.
3. Convite de agenda pela IA do chat com confirmação (cartão "Enviar convite", como o de e-mail).
4. Rotinas agendadas da IA (estilo "Agendamentos" do G4 OS): ex. "toda segunda 8h, o CSO prepara 5 apresentações" e "todo dia 18h, resumo por e-mail" — sempre com confirmação do envio.
5. Resposta de e-mail pela IA na mesma conversa ("responda o arquiteto que respondeu hoje") — a ferramenta já existe (responder_a); falta um teste real.
6. CNPJ dos escritórios (P1-8) como segunda fonte de contatos, além da web.
7. WhatsApp pela API oficial da Meta (precisa de conta comercial e aprovação de modelos) — hoje só abre o app.

## Estado em 09/11 (tarde)
Tudo do backlog abaixo que não depende do Fernando está feito e testado (ver CONTINUIDADE de 09/11). Restam só: P0-3 (SMTP, acesso dele), P1-8 (CNPJ, aguarda o OK), P2-14 (decidir os 37 vínculos), P2-15 (desligar o Zoho, só se ele pedir), P2-16 (Instagram/Meta, conta). NÃO lembrar o Fernando de revogar/trocar chaves (resolvido).

## O que falta no PROGRAMA (backlog técnico, em ordem)

### P0 — corrigir/garantir antes de crescer
1. **FEITO em 04/11 (aguarda confirmação ao longo dos dias) — Erro 502 intermitente na tela Calendário do Instagram** (`#/conteudo`): apareceu na 1ª tentativa do `navegador.mjs` duas vezes em 04/11 (passa ao repetir). Provável carga de `GET /produtos` com URLs assinadas das fotos; investigar o log da função `api` e, se for isso, pedir só os produtos com foto e em menos quantidade.
2. **FEITO em 04/11 (retry coberto por teste de domínio; não observado ao vivo) — Qualidade das respostas da IA** (modelo gratuito pequeno): às vezes responde sem consultar dados, se contradiz ou cita coisas que não existem. Já existe aviso e conferência; falta: quando a pergunta for de dados (vendas, funil, caixa, clientes) e o modelo não chamar nenhuma ferramenta, **refazer automaticamente uma vez exigindo a ferramenta**; testar com `uso_ia.mjs` e perguntas de exemplo.
3. **E-mail de login (Supabase Auth)**: conferir no painel o limite do envio padrão antes de convidar a equipe; se for baixo, preparar a configuração de SMTP próprio (gratuito, ex.: conta de e-mail da empresa) — a configuração final depende do Fernando passar o acesso.
4. **FEITO em 05/11 (decidido: manuais)** — Testes online que criam pedido real (`e2e_operacao`, `uso_orcamento`) estão fora do CI de propósito; decidir se entram no CI com limpeza total ou ficam manuais (hoje: pedido TESTE cancelado e série T).

### P1 — completar a estrutura
5. **FEITO em 05/11** — Fornecedores próprios (cadastro, ligado a compras e contas a pagar) — fecha a parte "fornecedores" do CSO-06.
6. **FEITO em 05/11** — Agenda por pessoa: as atividades diárias/semanais de cada cargo (Estrutura) virando tarefas no Radar para quem ocupa o cargo; base para "o que eu faço hoje" por pessoa (CSO-05/SEC-04).
7. **FEITO em 05/11 (sob demanda, por registro)** — Importar o histórico do CRM do Zoho (leads, negócios, atividades) para o funil próprio sem perder origem (CSO-05).
8. **Importação dos escritórios de arquitetura pelos dados abertos do CNPJ** (CNAE 7111-1/00 e 7410-2/02, região de SC) por um job mensal gratuito no GitHub Actions, entrando como alvos na Prospecção (CSO-17). **Aguarda o OK do Fernando** (regra de prospecção BIB-0107).
9. **FEITO em 05/11 (falta o Fernando testar num aparelho real)** — Aviso com o navegador fechado (Web Push com chaves VAPID nos segredos do Supabase; gratuito) — hoje os avisos só aparecem com o VEOS aberto (CIO-08).
10. **FEITO em 05/11 (código); falta o Fernando configurar o MCP nesta máquina** — MCP do VEOS ampliado ("tudo que eu pedir no Claude ele cria no VEOS"): ferramentas de criação pela API com as permissões do usuário — cliente, orçamento, pedido em rascunho, conta a pagar, tarefa —, sempre com rascunho + confirmação humana para o que for irreversível (CIO-06). Configurar o MCP nesta máquina depende do Fernando gerar o código (Minha conta → Acesso do Claude Code).
11. **FEITO em 05/11** — Avisos do assistente: incluir no chat flutuante as respostas dos diretores dadas em "Perguntar aos diretores" e as tarefas vencidas do dia (hoje entram só os alertas ALTO/CRÍTICO).
12. **FEITO em 05/11 (Marketing e Pós-venda; LACUNAs declaradas)** — Indicadores calculados sozinhos (marketing, pós-venda, satisfação e retrabalho) com fonte e LACUNA quando faltar dado (CMO-06, CXO-06).
13. **FEITO em 05/11 (sem conciliação automática com o extrato)** — Receita recorrente dos contratos de suporte (contrato → parcelas mensais → caixa e indicadores) (CFO-13, CXO-05).

### P2 — acabamento e independência do Zoho
14. **JÁ EXISTE a tela (Catálogo → Revisar duplicados); falta a decisão humana dos 37** — Vínculos de produto a revisar (37 "a_revisar" entre o catálogo do VEOS e os itens do Zoho): tela de revisão rápida; hoje a retomada de orçamentos antigos reconhece poucos itens do catálogo.
15. **Mesclar o catálogo com os itens do Zoho** e o roteiro de desligamento do Zoho por módulo (BIB-0077, COO-04, CIO-05) — só quando o Fernando pedir.
16. **Publicação automática no Instagram** pela API oficial da Meta (agendar os posts do calendário) — depende da conta comercial ligada a uma Página do Facebook e de quem aprova (CMO-03/CMO-10).
17. **FEITO em 05/11** — Histórico visível por registro nas telas dos setores (SEC-05) e procedimentos que faltam nos manuais (funil no CSO, obra nova no COO, Wi-Fi lento no CIO).
18. **FEITO em 05/11 (GET /cfo/orcamentos?resumo=1 para o montador e os preços)** — Desempenho: Formulário e telas do CFO carregam `GET /cfo/orcamentos` (~3 s, 220 KB); criar um resumo leve só com o faturamento de 12 meses para o montador de orçamento e o formulário.
19. **FEITO em 05/11 (ia.css removido; textos TESTE do usuário real conferidos)** — Limpeza: estilos antigos da tela IA (`apps/web/css/ia.css`, classes `.ia-*` não usadas), tela "Comando por voz" antiga e textos que ainda falam em "TESTE" para o usuário real.

## Depende do Fernando para o PROGRAMA funcionar por completo (não é operação da empresa)
- **Dizer onde o e-mail de teste de 12/11 caiu** no Hotmail (Caixa de entrada ou Lixo; CIO-19) e fazer a **primeira prospecção real** (CSO-19). Fotos próprias dos produtos quando puder (CMO-11).
- **Entrar com o login real uma vez**: MFA da direção, Validação guiada e um orçamento de verdade (os testes usaram robôs).
- **Reiniciar o VS Code e configurar o MCP `veos`** (Minha conta → Acesso do Claude Code → `node scripts/mcp/veos-mcp.mjs --configurar <código>`).
- OK para o item 8 (CNPJ), acesso para o SMTP (item 3), e, quando quiser, domínio próprio (CNAME + ORIGENS da `api` + Auth).

## Limites do ambiente
- Um `npm install --no-save <pacote>` remove o Playwright instalado antes: reinstale com `$env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD="1"; npm install --no-save --no-package-lock playwright@1.55.0` (a 1.65 estava quebrada no registro em 05/11).
- Heredocs grandes no Bash às vezes falham aqui: escreva arquivos com a ferramenta Write e edições com Edit/scripts pequenos.
- Cuidado com `$$` em `String.replace` (vira `$`): use função como substituição.
- O classificador de segurança bloqueia algumas ações automáticas (ex.: apagar com caminho de "Program Files" no mesmo comando); separe os comandos.
- A Supabase CLI interativa trava aqui; se precisar logar de novo, use `npx supabase login --token <PAT de escopo completo>`.
- Edge headless é o navegador dos testes de tela; o Playwright usa o Edge instalado (`channel: "msedge"`).




## Pedir função nova (23/12/2026) - FLUXO FINAL
- **Desde 28/12/2026 não depende da IA**: o VEOS confere cada resposta do painel e cada conversa do conector, abre o pedido, manda o e-mail até chegar e avisa o Fernando quando ele não sai e quando fica pronto (ESTADO_ATUAL, "Nenhum pedido sem retorno"). A evidência do `--encerrar` é o texto que ele lê: escreva em palavras simples o que ficou pronto. Parado por falta de algo que não é código: `--esperar <id> "o que falta e com quem está"`; o motivo aparece para ele em Hoje e vai como recado para a IA dele.
- A IA do painel e o muse (ChatGPT/Claude pelo link do MCP remoto) NUNCA dizem "não consigo": chamam `veos_pedir_funcao_nova` (pedido, o que faltou, ideia). Isso abre a demanda "[FUNÇÃO NOVA] ..." em Tecnologia e o VEOS manda e-mail (Brevo, remetente contato@, para o Gmail da VOICE) com assunto "VEOS-FUNCAO-NOVA DEM-xxxxx".
- Rotina na nuvem `trig_01X6sV5NArmAaEeCeQ5rpgRf` (claude.ai/code/routines), de hora em hora: lê o e-mail, debate com subagente especialista do setor + revisor técnico, implementa, roda os testes, dá push na main e põe o rótulo VEOS-processado. Registra em `docs/PEDIDOS_FUNCAO_NOVA.md`. Está DESLIGADA até o VEOS ter uso; um agendamento local liga em 29/12/2026 8h03 (só vale com o VS Code aberto; senão ligar pelo link).
- O GitHub publica sozinho: `publicar-site` (apps/**) e `publicar-funcoes` (supabase/functions/**, usa o segredo SUPABASE_ACCESS_TOKEN, já criado; token `github-publicar-funcoes-2` no Supabase, sem validade). Testado em 24/12/2026: sucesso.
- Em sessão local: `node scripts/mcp/vigia-pedidos.mjs` (sem IA) lê as demandas pendentes; encerrar a demanda no VEOS (transição) com base em `docs/PEDIDOS_FUNCAO_NOVA.md`. MCP local configurado em ~/.veos (se "MCP sem acesso": gerar outro código em Minha conta).
- Link do muse: Integrações, escopo completo, SEM validade (segredo só aparece uma vez; nunca gravar). Não serve a chave do Claude Code (é sessão pessoal que gira a cada uso).
- Autorizado pelo Fernando: criar, testar, commit, push e publicar sem perguntar, EXCETO pagar, aceitar orçamento, gerar pedido, política/meta/alçada/imposto, enviar a terceiros e apagar dados.
- Tirado do plano: botão Aprovar no Hoje, resumo diário das 8h, frases prontas no Hoje.
- Pendente do Workspace: cancelar só na renovação (15/05/2027, sem taxa); backups do Takeout (contato@ e voice@) baixados em VOICE_backup_google_20261223 na pasta do usuário (fora do repo). Não cancelar o "Registro do domínio".
- Lista das funções que a IA já tem: `docs/FUNCOES_DA_IA.md`.
