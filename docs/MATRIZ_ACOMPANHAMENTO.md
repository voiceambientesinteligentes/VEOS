---
type: Histórico
title: "Matriz de acompanhamento (21/12/2026)"
description: "Fotografia de 21/12/2026 de cada tópico do projeto, por ID e diretoria; substituída pela tela Pendências do projeto. Grande: buscar pelo ID (ex.: CFO-01)."
tags: [pendencias, gerado]
---

# Matriz de acompanhamento e verdade do projeto

> **Gerado por `node scripts/gerar-matriz.mjs`. Não editar à mão**: edite o mapa de reconciliação no script e gere de novo.
> Fonte: `apps/web/js/data/pendencias_projeto.js` (114 tópicos, inalterado) cruzado com README, PLANO_EXECUCAO, DECISOES,
> CONTINUIDADE, ESTADO_ATUAL, PROXIMA_SESSAO, código e migrações. Divergências em `docs/RECONCILIACAO_PENDENCIAS.md`.

**Versão observada:** repositório local `1f8f8ca`. O site publicado e o Supabase **não foram conferidos** por esta matriz. Por isso nenhum item está VALIDADO.

## Como ler os estados

| Estado | Significado |
|---|---|
| IMPLEMENTADO | Existe no código/documentação e o painel diz "feito", **sem** evidência de teste demonstrada no ambiente. |
| VALIDADO | Só com evidência demonstrada no ambiente indicado. **Nenhum item hoje.** |
| PENDENTE | Falta construir (software) ou executar (ação da VOICE). |
| AGUARDANDO TESTE | Há implementação, falta teste/validação no ambiente publicado ou com pessoa real. Não execute testes sem pedido do Fernando. |
| DECISÃO DA VOICE | Depende de decisão de Fernando, contador, jurídico ou direção. Proposta, precedente ou silêncio não é aprovação. |
| BLOQUEADO | Impedido por custo, fonte inexistente ou dependência externa. |
| ADIADO-SEÇÃO-5 | Fluxo congelado por ordem do Fernando (produtos, clientes/parceiros, prospecção, orçamentos, aprovação comercial, pedidos, contratos, compras, estoque, obras, financeiro operacional, pós-venda/suporte). Entre parênteses, a situação de base. Só Fernando reabre. |

## Resumo

| Estado | Tópicos |
|---|---|
| IMPLEMENTADO | 18 |
| VALIDADO | 0 |
| PENDENTE | 23 |
| AGUARDANDO TESTE | 2 |
| DECISÃO DA VOICE | 30 |
| BLOQUEADO | 3 |
| ADIADO-SEÇÃO-5 | 38 |
| **Total** | **114** |

Estado no painel atual: feito: 32 | andamento: 5 | pendente: 73 | bloqueado: 4.
Natureza: software 46 | operacional da VOICE 61 | mista 7.

## 1. Pendências do SOFTWARE (o Claude constrói) fora do congelamento

### Pendente ou em andamento (6)

| ID | Diretoria | Requisito | Evidência | Ambiente | Versão observada | Responsável | Dependência | Prioridade | Critério de aceite | Próxima ação | Estado |
|---|---|---|---|---|---|---|---|---|---|---|---|
| CSO-08 | CSO | Procedimento do funil comercial no manual do CSO | Painel: PROXIMA_SESSAO · Manuais | painel/documentacao | local 1f8f8ca | Claude | Conhecimento do setor; gerar-catalogo --verificar | Media | Procedimento no manual e aparecendo em "O que você precisa?". | Pesquisar com fontes. | PENDENTE |
| CMO-04 | CMO | Piloto de campanha revisável sem vazar custos | Painel: PLANO_EXECUCAO · P11 | painel/documentacao | local 1f8f8ca | Claude | Nao pode vazar custos; usar casos sinteticos | Media | Campanha revisada pelo Fernando sem custo exposto. | Confirmar com o Fernando se o piloto continua no escopo. | PENDENTE |
| CMO-06 | CMO | Valores dos indicadores calculados sozinhos | Painel: ESTADO_ATUAL · Setores vivos (Ainda não) | painel/documentacao | local 1f8f8ca | Claude | — | Media | Indicadores do CMO com valor e fonte. | Escolher os indicadores do CMO com dado disponível. | PENDENTE |
| CIO-12 | CIO | Procedimento de diagnóstico de Wi-Fi lento no manual | Painel: PROXIMA_SESSAO · Manuais | painel/documentacao | local 1f8f8ca | Claude | — | Media | Procedimento publicado. | Pesquisar com fontes. | PENDENTE |
| SEC-04 | SEC | Agenda de atividades | Painel: PROXIMA_SESSAO · Backlog 4; tests/online/e2e_agenda.mjs; veos_agenda e veos_criar_evento (MCP) | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Media | Agenda ligada aos negócios. | Fazer junto com CSO-05. | AGUARDANDO TESTE |
| SEC-05 | SEC | Histórico visível por registro nas telas dos setores | Painel: ESTADO_ATUAL · Setores vivos (Ainda não) | painel/documentacao | local 1f8f8ca | Claude | — | Media | Ficha mostra quem mudou o quê e quando. | Mostrar a linha do tempo na ficha do registro. | PENDENTE |

### Implementado, falta validar no ambiente (17)

| ID | Diretoria | Requisito | Evidência | Ambiente | Versão observada | Responsável | Dependência | Prioridade | Critério de aceite | Próxima ação | Estado |
|---|---|---|---|---|---|---|---|---|---|---|---|
| CFO-01 | CFO | Política V1/V1.1 como regras no sistema | Painel: ESTADO_ATUAL · Setor Financeiro online; supabase/functions/_shared/dominio; tests/regras (paridade TS x Python); sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Testes de paridade passando (500 + 300 casos). | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CMO-01 | CMO | Setor, manual e modelos de mensagem | Painel: ESTADO_ATUAL · Setores vivos; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Validado pelo gerador de catálogo. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CMO-02 | CMO | Captação: gráficos de contatos, geração de contatos e showroom | Painel: ESTADO_ATUAL · 02/10; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Tela do painel do dono testada. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CMO-08 | CMO | Calendário do Instagram e rotina de publicação | Painel: ESTADO_ATUAL · Operação comercial do zero (04/11); sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Telas e domínio testados. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CIO-01 | CIO | Base: API, banco com RLS, Zoho espelho e edição, PWA e busca | Painel: ESTADO_ATUAL; apps/web, supabase/functions, supabase/migrations (59 arquivos); SW veos-v16 em apps/web/sw.js; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Online api 15, financeiro 12, sistema 56. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CIO-02 | CIO | P0: validação guiada, saúde, usuários e MFA, exportação, backup e CI | Painel: ESTADO_ATUAL · P0; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Segredos do GitHub criados em 01/10; backup e CI executados. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CIO-03 | CIO | Motores de IA gratuitos com fila do Claude Code | Painel: PROXIMA_SESSAO · Motores de IA; supabase/functions/ia-fila; _shared/ia; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Testes ia 23; teste online com chave real. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CIO-06 | CIO | MCP do VEOS ampliado (criar pelo Claude) | Painel: PROXIMA_SESSAO · Para o FINAL; MCP: veos_criar_* e veos_atualizar_registro (ESTADO_ATUAL P1-10); e2e_mcp.mjs e e2e_mcp_remoto.mjs | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Baixa | Ferramentas de criação testadas online. | Minha conta → Acesso do Claude Code → node scripts/mcp/veos-mcp.mjs --configurar <código>. | IMPLEMENTADO |
| CIO-15 | CIO | Conectar o Gmail da VOICE ao VEOS (para a IA enviar e ver as respostas) | Painel: ESTADO_ATUAL · 10/11 (noite) — IA que executa; ponte Gmail v2 (ESTADO_ATUAL 10/11); sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Integrações mostra "Conectado" com a conta da VOICE e o teste passa. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CIO-17 | CIO | Conectar a Brevo (envio de e-mails com aviso de entregue, aberto, voltou e spam) | Painel: ESTADO_ATUAL · 11/11 — Brevo e Gmail; supabase/functions/brevo; e2e do envio simulado; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Integrações mostra a Brevo “Conectada”, avisos ligados e o teste entregue. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CIO-18 | CIO | E-mail profissional: sair como contato@ da VOICE e com o visual da marca | Painel: ESTADO_ATUAL · 12/11; apps/web/js/domain/email_visual.js; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Integrações mostra o remetente contato@ e o teste chegou com o visual novo. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CHRO-01 | CHRO | Usuários e acessos por setor, MFA e histórico | Painel: ESTADO_ATUAL · P0; tabelas membros/papeis; MFA como regra de perfil protegido; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Banco 13/13, telas 14/14. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CHRO-02 | CHRO | Registro de acesso a dados pessoais (LGPD) | Painel: ESTADO_ATUAL · P1 e P2; migracao 20261001220000_lgpd_acessos.sql; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Tela de acessos testada. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| SEC-01 | SEC | Caixa de saída, resumo do dia e avisos | Painel: ESTADO_ATUAL · P1; caixa de saida, resumo do dia; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Banco 8/8. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| SEC-02 | SEC | Radar de alertas e tarefas por setor | Painel: ESTADO_ATUAL · Setores vivos; radar de alertas; varredura a cada 10 min; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Online setores 9. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CEO-01 | CEO | Biblioteca e governança | Painel: ESTADO_ATUAL · Biblioteca; migracao 20261001100000_biblioteca.sql; contagens agregadas de 21/12 (ver docs/VOICE_360_SITUACAO.md); sem teste reexecutado… | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Banco 20/20. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CEO-02 | CEO | Plano da VOICE, painel do dono, conselho e perguntas aos diretores | Painel: ESTADO_ATUAL; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Alta | Telas testadas. | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |

## 2. Pendências OPERACIONAIS e decisões da VOICE fora do congelamento

### Decisões da VOICE (30)

| ID | Diretoria | Requisito | Evidência | Ambiente | Versão observada | Responsável | Dependência | Prioridade | Critério de aceite | Próxima ação | Estado |
|---|---|---|---|---|---|---|---|---|---|---|---|
| CFO-05 | CFO | Alíquotas reais de imposto (2026 e 2027) | Painel: PROXIMA_SESSAO · item 4 | painel/documentacao | local 1f8f8ca | Contador | Contador (regime, anexo, aliquota 2026 e previsao 2027); BIB-0094 | Alta | Alíquota com fonte oficial e o rótulo ADOTADA some das telas. | Pedir ao contador regime, anexo e aliquota efetiva e registrar no Formulario do CFO | DECISÃO DA VOICE |
| CFO-09 | CFO | Decidir as propostas financeiras da Biblioteca | Painel: PROXIMA_SESSAO · Decisões 1 | painel/documentacao | local 1f8f8ca | Fernando | BIB-0038 e BIB-0040 so apos resposta do contador (CFO-05) | Alta | Propostas com decisão registrada. | Biblioteca → Revisões: abrir cada proposta e ler a recomendação registrada. | DECISÃO DA VOICE |
| CFO-10 | CFO | Alçadas financeiras ainda em branco | Painel: PROXIMA_SESSAO · Decisões 2 | painel/documentacao | local 1f8f8ca | Fernando | 9 alcadas com autoridade indefinida na Biblioteca | Alta | As 4 lacunas viram decisão ou ficam marcadas como não aplicáveis. | Decidir cada alçada (quem aprova e até quanto). | DECISÃO DA VOICE |
| CFO-12 | CFO | Plano de contas gerencial (PL-049) e régua de cobrança (PL-050) | Painel: ESTADO_ATUAL · Caixa; PROXIMA_SESSAO · próximo bloco | painel/documentacao | local 1f8f8ca | Fernando | PL-049 e PL-050 do Plano da VOICE; a regua de cobranca e financeiro operacional (ADIADO-SEÇÃO-5) | Media | PL-049 e PL-050 decididas. | Plano da VOICE: aprovar ou ajustar PL-049. | DECISÃO DA VOICE |
| CFO-15 | CFO | Estrutura do setor: controller e analistas, com a agenda de cada um | Painel: Estrutura da empresa (#/estrutura) · setores/*.json | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | Estrutura aprovada por você e registrada na Biblioteca; o rótulo Proposta sai dos cargos. | Abrir Comando → Estrutura da empresa → aba CFO. | DECISÃO DA VOICE |
| CFO-17 | CFO | Ajustar os valores estimados e a produtividade no Formulário do CFO | Painel: ESTADO_ATUAL · 04/11 (estimativas, modelo de negócio, captação) | painel/documentacao | local 1f8f8ca | Fernando | Valores ESTIMADOS afetam preco e condicao dos orcamentos; confirmar sem alterar fluxos | Alta | Alertas CAIXA_CFO_VALORES_ESTIMADOS e CAIXA_CFO_PRODUTIVIDADE_ALTA resolvidos sozinhos. | Ferramentas do CFO → Formulário do CFO: o quadro amarelo lista cada valor estimado. | DECISÃO DA VOICE |
| CSO-07 | CSO | Decidir o ticket mínimo (BIB-0039) | Painel: PROXIMA_SESSAO · Decisões 1 | painel/documentacao | local 1f8f8ca | Fernando | Recomendacao registrada na BIB-0039 (nao aprovar como bloqueio, contraria BIB-0022) | Alta | Proposta com decisão registrada. | Ler a proposta e a recomendação. | DECISÃO DA VOICE |
| CSO-10 | CSO | Decidir a RT a arquitetos registrados no CAU (BIB-0105) | Painel: Biblioteca · BIB-0105 | painel/documentacao | local 1f8f8ca | Fernando | Advogado; BIB-0105 e BIB-0078 (RT a arquiteto registrado no CAU) | Alta | Decisão registrada; o VEOS ajustado se mudar. | Ler a BIB-0105 e a BIB-0078. | DECISÃO DA VOICE |
| CSO-11 | CSO | Aprovar quem define cada meta e definir faturamento e mix por segmento (BIB-0106) | Painel: Biblioteca · BIB-0106 | painel/documentacao | local 1f8f8ca | Fernando | BIB-0106 | Alta | Metas aprovadas no Plano da VOICE. | Aprovar o mapa de donos. | DECISÃO DA VOICE |
| CSO-13 | CSO | Estrutura do setor: diretor → gerente comercial → vendedores, SDR, orçamentista e assiste… | Painel: Estrutura da empresa (#/estrutura) · setores/*.json | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | Estrutura aprovada por você e registrada na Biblioteca; o rótulo Proposta sai dos cargos. | Abrir Comando → Estrutura da empresa → aba CSO. | DECISÃO DA VOICE |
| CMO-03 | CMO | Alçada de comunicação externa | Painel: PROXIMA_SESSAO · Decisões 2 | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | Alçada registrada; regras do CMO usam a decisão. | Decidir quem aprova comunicação externa e em quais casos. | DECISÃO DA VOICE |
| CMO-05 | CMO | Metas de captação aprovadas | Painel: ESTADO_ATUAL · Plano da VOICE | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | Itens do CMO sem estado "proposto". | Plano da VOICE → itens do CMO. | DECISÃO DA VOICE |
| CMO-07 | CMO | Estrutura do setor: coordenação de marketing, conteúdo, performance e eventos | Painel: Estrutura da empresa (#/estrutura) · setores/*.json | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | Estrutura aprovada por você e registrada na Biblioteca; o rótulo Proposta sai dos cargos. | Abrir Comando → Estrutura da empresa → aba CMO. | DECISÃO DA VOICE |
| CMO-10 | CMO | Publicação automática no Instagram pela API oficial da Meta | Painel: ESTADO_ATUAL · 04/11 (estimativas, modelo de negócio, captação) | painel/documentacao | local 1f8f8ca | Fernando | Conta e app Meta, autorizacao do Fernando; depende de CMO-09 | Media | Posts do calendário publicados no horário, com aprovação registrada. | Conta do Instagram como Profissional (Empresa) ligada a uma Página do Facebook. | DECISÃO DA VOICE |
| COO-09 | COO | Estrutura do setor: gerente de obras → coordenador de campo → técnicos; compras e qualida… | Painel: Estrutura da empresa (#/estrutura) · setores/*.json | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | Estrutura aprovada por você e registrada na Biblioteca; o rótulo Proposta sai dos cargos. | Abrir Comando → Estrutura da empresa → aba COO. | DECISÃO DA VOICE |
| CIO-10 | CIO | Repositório público × site no ar | Painel: ESTADO_ATUAL · 02/10 | painel/documentacao | local 1f8f8ca | Fernando | Opcoes de visibilidade do repositorio e impacto no site | Baixa | Decisão registrada. | Decidir manter público (dados reais ficam só no banco) ou migrar. | DECISÃO DA VOICE |
| CIO-16 | CIO | Pesquisa na web mais estável (opcional): chave grátis do Tavily | Painel: ESTADO_ATUAL · 10/11 (noite) — IA que executa | painel/documentacao | local 1f8f8ca | Fernando | Opcional; chave gratuita do Tavily | Media | Integrações mostra Tavily ligado. | Criar a conta em app.tavily.com e copiar a API key. | DECISÃO DA VOICE |
| CIO-14 | CIO | Estrutura do setor: líder técnico, programação, redes, sistemas e segurança | Painel: Estrutura da empresa (#/estrutura) · setores/*.json | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | Estrutura aprovada por você e registrada na Biblioteca; o rótulo Proposta sai dos cargos. | Abrir Comando → Estrutura da empresa → aba CIO. | DECISÃO DA VOICE |
| CXO-07 | CXO | Estrutura do setor: coordenação de CX, atendimento (N1), técnico (N2) e contratos | Painel: Estrutura da empresa (#/estrutura) · setores/*.json | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | Estrutura aprovada por você e registrada na Biblioteca; o rótulo Proposta sai dos cargos. | Abrir Comando → Estrutura da empresa → aba CXO. | DECISÃO DA VOICE |
| CHRO-04 | CHRO | Alçada de contratações | Painel: PROXIMA_SESSAO · Decisões 2 | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Media | Alçada registrada. | Decidir quem aprova contratação. | DECISÃO DA VOICE |
| CHRO-05 | CHRO | Retenção de dados (BIB-0051) e termo de uso interno (BIB-0052) | Painel: PROXIMA_SESSAO · Decisões 1 | painel/documentacao | local 1f8f8ca | Juridico | Advogado; BIB-0051 e BIB-0052 | Alta | Duas propostas decididas. | Enviar as duas propostas ao jurídico. | DECISÃO DA VOICE |
| CHRO-07 | CHRO | Estrutura do setor: DP, segurança do trabalho, LGPD, capacitação e liderança | Painel: Estrutura da empresa (#/estrutura) · setores/*.json | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | Estrutura aprovada por você e registrada na Biblioteca; o rótulo Proposta sai dos cargos. | Abrir Comando → Estrutura da empresa → aba CHRO. | DECISÃO DA VOICE |
| SEC-03 | SEC | Política de envio de mensagens | Painel: ESTADO_ATUAL · Setores vivos; CLAUDE.md | painel/documentacao | local 1f8f8ca | Fernando | Politica de envio: nada sai sem confirmacao | Media | Decisão registrada; sem ela, nada muda. | Decidir se algum tipo de mensagem pode sair automaticamente. | DECISÃO DA VOICE |
| SEC-06 | SEC | Estrutura do setor: assistente executiva, recepção, pendências e arquivo | Painel: Estrutura da empresa (#/estrutura) · setores/*.json | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | Estrutura aprovada por você e registrada na Biblioteca; o rótulo Proposta sai dos cargos. | Abrir Comando → Estrutura da empresa → aba SEC. | DECISÃO DA VOICE |
| CEO-03 | CEO | Decidir as propostas em consulta na Biblioteca | Painel: PROXIMA_SESSAO · Decisões 1 | painel/documentacao | local 1f8f8ca | Fernando | Decisao do Fernando; proposta ou silencio nao e aprovacao | Alta | Nenhuma proposta fica em consulta sem prazo. | Biblioteca → Revisões. | DECISÃO DA VOICE |
| CEO-04 | CEO | Assuntos reservados ao fundador e precedência entre autoridades | Painel: PROXIMA_SESSAO · Decisões 2 | painel/documentacao | local 1f8f8ca | Fernando | 9 alcadas com autoridade indefinida (21/12) | Alta | Governança sem lacuna nesses 3 pontos. | Listar os assuntos reservados. | DECISÃO DA VOICE |
| CEO-05 | CEO | Aprovar o Plano da VOICE (itens propostos) | Painel: ESTADO_ATUAL · Plano da VOICE | painel/documentacao | local 1f8f8ca | Fernando | Os 50 itens do plano estavam propostos (21/12) | Alta | Nenhum item importante parado em "proposto". | Plano da VOICE: revisar por fase. | DECISÃO DA VOICE |
| CEO-06 | CEO | Critério para declarar o projeto concluído | Painel: CLAUDE.md · Regras que não mudam | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Baixa | Critério registrado e verificado; aba removida. | Para cada diretor, listar o que precisa estar verde. | DECISÃO DA VOICE |
| CEO-07 | CEO | Estrutura da empresa inteira e ordem das contratações | Painel: Estrutura da empresa (#/estrutura) · setores/*.json | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | Estrutura aprovada por você e registrada na Biblioteca; o rótulo Proposta sai dos cargos. | Abrir Comando → Estrutura da empresa → Organograma e depois a aba "Quem acumula". | DECISÃO DA VOICE |
| CEO-09 | CEO | Confirmar como decisão: o cliente principal é o arquiteto | Painel: ESTADO_ATUAL · 04/11 (estimativas, modelo de negócio, captação) | painel/documentacao | local 1f8f8ca | Fernando | Registrar como decisao na Biblioteca; declarado pelo fundador em 04/11 (MCP), falta registro formal | Alta | Decisão vigente na Biblioteca. | Biblioteca → Decisões: registrar "Cliente principal: arquiteto/designer (especificador)". | DECISÃO DA VOICE |

### Ações e dados da VOICE (19)

| ID | Diretoria | Requisito | Evidência | Ambiente | Versão observada | Responsável | Dependência | Prioridade | Critério de aceite | Próxima ação | Estado |
|---|---|---|---|---|---|---|---|---|---|---|---|
| CFO-11 | CFO | Padrões financeiros em rascunho no acervo | Painel: Acervo 04 - PADROES · CLAUDE.md | painel/documentacao | local 1f8f8ca | Fernando | Acervo `04 - PADROES` do VOICE_360 nao encontrado neste computador (ver docs/VOICE_360_SITUACAO.md); evidencias congeladas | Media | Cada rascunho promovido ou descartado por decisão registrada. | Revisar cada rascunho. | BLOQUEADO |
| CFO-IA | CFO | Para o CFO-agente opinar bem: custos e decisões reais | Painel: Agentes reativos · 21/12/2026 | painel/documentacao | local 1f8f8ca | Fernando | Fernando fornece custos e decisoes reais; o motor dos agentes e independente | Alta | Os pareceres do CFO deixam de dar SEM_DADOS por falta de custo e passam a apontar margem real. | Responder ao que o CFO-agente pede (Entrevista da empresa / Retorno dos diretores) | PENDENTE |
| CSO-IA | CSO | Para o CSO-agente opinar bem: decisões comerciais | Painel: Agentes reativos · 21/12/2026 | painel/documentacao | local 1f8f8ca | Fernando | Fernando fornece decisoes comerciais; motor dos agentes independente | Alta | O CSO usa metas e cadência aprovadas, e o motivo das perdas, nos pareceres. | Decidir com o advogado a RT/comissão ao arquiteto (BIB-0105). | PENDENTE |
| CMO-09 | CMO | Aprovar a rotina do Instagram e começar a publicar | Painel: ESTADO_ATUAL · Operação comercial do zero (04/11) | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | Primeiras 4 semanas publicadas. | Aprovar a rotina do Instagram e comecar a publicar | PENDENTE |
| CMO-11 | CMO | Fotos próprias dos produtos (para e-mails e Instagram) | Painel: ESTADO_ATUAL · 12/11 | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Media | Produtos mais usados com foto própria. | Escolher os produtos que mais aparecem em propostas e e-mails. | PENDENTE |
| CMO-IA | CMO | Para o CMO-agente opinar bem: material e autorizações | Painel: Agentes reativos · 21/12/2026 | painel/documentacao | local 1f8f8ca | Fernando | Fernando fornece material e autorizacoes | Alta | O CMO avalia atribuição, entregabilidade e conteúdo com base em material e regras suas. | Enviar fotos próprias e cases autorizados pelo cliente (CMO-11). | PENDENTE |
| COO-IA | COO | Para o COO-agente opinar bem: prazos e padrões reais | Painel: Agentes reativos · 21/12/2026 | painel/documentacao | local 1f8f8ca | Fernando | Fernando fornece prazos e padroes reais | Alta | O COO compara o prazo e o escopo dos pedidos com a sua realidade, não com média genérica. | Informar o prazo real (lead time) dos fornecedores principais, inclusive importação. | PENDENTE |
| CIO-07 | CIO | Domínio próprio | Painel: PROXIMA_SESSAO · Backlog 7 | painel/documentacao | local 1f8f8ca | Fernando | Custo e DNS: nao alterar DNS nem contratar nesta etapa | Baixa | Site abre no domínio próprio e o login funciona. | Comprar/apontar o domínio. | BLOQUEADO |
| CIO-09 | CIO | Trocar as chaves de IA expostas | Painel: PROXIMA_SESSAO · Pendente no final; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Fernando | — | Baixa | Chaves novas ativas e as antigas revogadas. (Fernando deu como resolvido em 09/11/2026: não lembrar mais.) | Validar no ambiente publicado (sob pedido de teste) | IMPLEMENTADO |
| CIO-11 | CIO | Pipeline V2 do acervo: item 30 e Writer de produção | Painel: ESTADO_ATUAL · Bloqueado | painel/documentacao | local 1f8f8ca | Fernando | Acervo VOICE_360/VOICE360-V2 nao encontrado neste computador; evidencias congeladas | Media | Item 30 classificado e cenários executados. | Analisar a fonte do item 30. | BLOQUEADO |
| CIO-19 | CIO | Conferir onde o e-mail novo chega (Caixa de entrada ou Lixo eletrônico) | Painel: ESTADO_ATUAL · 12/11 | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | E-mails da VOICE chegando na Caixa de entrada. | Fernando confere onde o e-mail novo chega (Caixa de entrada ou Lixo eletronico) | PENDENTE |
| CIO-IA | CIO | Para o CIO-agente opinar bem: inventário e decisões de segurança | Painel: Agentes reativos · 21/12/2026 | painel/documentacao | local 1f8f8ca | Fernando | Fernando fornece inventario e decisoes de seguranca | Alta | O CIO acompanha reputação do domínio e riscos com inventário e decisões suas. | Fazer o teste no Hotmail/Outlook e informar onde o e-mail caiu (CIO-19). | PENDENTE |
| CXO-IA | CXO | Para o CXO-agente opinar bem: garantia, suporte e preços | Painel: Agentes reativos · 21/12/2026 | painel/documentacao | local 1f8f8ca | Fernando | Fernando fornece garantia, suporte e precos | Alta | O CXO compara cada pedido e contrato com garantia e SLA aprovados. | Aprovar o texto de garantia e os prazos com o jurídico (o VEOS não inventa prazo de garantia). | PENDENTE |
| CHRO-03 | CHRO | Dar acesso à equipe e definir os papéis | Painel: PROXIMA_SESSAO · Primeiros passos | painel/documentacao | local 1f8f8ca | Fernando | Decisao de papeis; MFA (BIB-0046) | Alta | Pelo menos um membro humano por setor que dá parecer. | Sistema → Usuários: dar acesso a cada pessoa. | PENDENTE |
| CHRO-06 | CHRO | Rodar o rito de pareceres com pessoas | Painel: ESTADO_ATUAL · Biblioteca | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Media | Um parecer real concluído. | Pedir um parecer real de teste. | PENDENTE |
| CHRO-IA | CHRO | Para o CHRO-agente opinar bem: equipe e regras | Painel: Agentes reativos · 21/12/2026 | painel/documentacao | local 1f8f8ca | Fernando | Fernando fornece equipe e regras | Alta | O CHRO compara a carga dos pedidos com a equipe real e aponta treinamento e segurança. | Cadastrar a equipe (CLT ou PJ) e os papéis, sem dados pessoais desnecessários. | PENDENTE |
| SEC-IA | SEC | Para o SEC-agente opinar bem: documentos aprovados | Painel: Agentes reativos · 21/12/2026 | painel/documentacao | local 1f8f8ca | Fernando | Fernando fornece documentos aprovados | Alta | O SEC aponta o que falta formalizar contra modelos aprovados. | Aprovar os modelos de contrato, aceite e termo de uso de dados com o jurídico. | PENDENTE |
| CEO-08 | CEO | Começar a operar pela tela guia | Painel: ESTADO_ATUAL · Operação comercial do zero (04/11) | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Alta | Todas as etapas verificáveis marcadas como feitas. | Abrir Começar a operar. | PENDENTE |
| CEO-IA | CEO | Para os diretores-agentes melhorarem: o seu retorno semanal | Painel: Agentes reativos · 21/12/2026 | painel/documentacao | local 1f8f8ca | Fernando | Fernando avalia pareceres (retorno semanal); motor de licoes ja existe (migracao 20261221130000) | Alta | Os pareceres melhoram semana a semana com as lições aprovadas. | Em Sistema → Saúde, avaliar os pareceres (útil, errado, alarme falso) com o motivo. | PENDENTE |

### Mistas (software e VOICE) (4)

| ID | Diretoria | Requisito | Evidência | Ambiente | Versão observada | Responsável | Dependência | Prioridade | Critério de aceite | Próxima ação | Estado |
|---|---|---|---|---|---|---|---|---|---|---|---|
| CIO-04 | CIO | Validação guiada com login real e MFA da direção | Painel: PROXIMA_SESSAO · Primeiros passos | painel/documentacao | local 1f8f8ca | Fernando | BIB-0046 (MFA); testes de recuperacao em ambiente isolado antes de ativar (Lote 2) | Alta | Rodada completa registrada como referência. | Minha conta: cadastrar o app autenticador e ligar os avisos. | PENDENTE |
| CIO-08 | CIO | Aviso com a aba fechada (Web Push) | Painel: PROXIMA_SESSAO · Backlog 6; sw.js; e2e_push.mjs; chaves VAPID (ESTADO_ATUAL P1-9) | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | Auditoria: nenhuma inscricao real de Web Push; precisa de um aparelho real inscrito | Media | Alerta alto chega com o navegador fechado. | Fernando liga os avisos em Ajustes > Minha conta e confirma o recebimento | AGUARDANDO TESTE |
| CIO-13 | CIO | Site da VOICE expõe chave da API da Anthropic e a senha da área interna (BIB-0104) | Painel: Biblioteca · BIB-0104; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Fernando | — | Alta | Chave revogada e site no ar sem a chave. (Fernando confirmou como feito em 09/11/2026.) | Validar no ambiente publicado (sob pedido de teste) | PENDENTE |
| CEO-10 | CEO | Entrevista da empresa: terminar as perguntas que faltam | Painel: Entrevista guiada · 21/12/2026; supabase/functions/entrevista; tests/online/e2e_entrevista.mjs | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Fernando | Fernando responde; nao alterar cadastros reais | Alta | Entrevista com as obrigatórias respondidas e o arquivo final gerado. | Responder em Sistema → Entrevista da empresa, ou pelo link novo do ChatGPT (Integrações; vale 90 dias). | PENDENTE |

## 3. Aguardando teste ou bloqueados

### Aguardando teste (2)

| ID | Diretoria | Requisito | Evidência | Ambiente | Versão observada | Responsável | Dependência | Prioridade | Critério de aceite | Próxima ação | Estado |
|---|---|---|---|---|---|---|---|---|---|---|---|
| CIO-08 | CIO | Aviso com a aba fechada (Web Push) | Painel: PROXIMA_SESSAO · Backlog 6; sw.js; e2e_push.mjs; chaves VAPID (ESTADO_ATUAL P1-9) | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | Auditoria: nenhuma inscricao real de Web Push; precisa de um aparelho real inscrito | Media | Alerta alto chega com o navegador fechado. | Fernando liga os avisos em Ajustes > Minha conta e confirma o recebimento | AGUARDANDO TESTE |
| SEC-04 | SEC | Agenda de atividades | Painel: PROXIMA_SESSAO · Backlog 4; tests/online/e2e_agenda.mjs; veos_agenda e veos_criar_evento (MCP) | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Media | Agenda ligada aos negócios. | Fazer junto com CSO-05. | AGUARDANDO TESTE |

### Bloqueados (3)

| ID | Diretoria | Requisito | Evidência | Ambiente | Versão observada | Responsável | Dependência | Prioridade | Critério de aceite | Próxima ação | Estado |
|---|---|---|---|---|---|---|---|---|---|---|---|
| CFO-11 | CFO | Padrões financeiros em rascunho no acervo | Painel: Acervo 04 - PADROES · CLAUDE.md | painel/documentacao | local 1f8f8ca | Fernando | Acervo `04 - PADROES` do VOICE_360 nao encontrado neste computador (ver docs/VOICE_360_SITUACAO.md); evidencias congeladas | Media | Cada rascunho promovido ou descartado por decisão registrada. | Revisar cada rascunho. | BLOQUEADO |
| CIO-07 | CIO | Domínio próprio | Painel: PROXIMA_SESSAO · Backlog 7 | painel/documentacao | local 1f8f8ca | Fernando | Custo e DNS: nao alterar DNS nem contratar nesta etapa | Baixa | Site abre no domínio próprio e o login funciona. | Comprar/apontar o domínio. | BLOQUEADO |
| CIO-11 | CIO | Pipeline V2 do acervo: item 30 e Writer de produção | Painel: ESTADO_ATUAL · Bloqueado | painel/documentacao | local 1f8f8ca | Fernando | Acervo VOICE_360/VOICE360-V2 nao encontrado neste computador; evidencias congeladas | Media | Item 30 classificado e cenários executados. | Analisar a fonte do item 30. | BLOQUEADO |

## 4. Congelados (ADIADO-SEÇÃO-5)

### Fluxos adiados (38)

| ID | Diretoria | Requisito | Evidência | Ambiente | Versão observada | Responsável | Dependência | Prioridade | Critério de aceite | Próxima ação | Estado |
|---|---|---|---|---|---|---|---|---|---|---|---|
| CFO-02 | CFO | Precificação, diagnóstico e correção de orçamento | Painel: ESTADO_ATUAL · 07/10; ESTADO_ATUAL 07/10; ferramentas do CFO; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Cálculo do EST-000966 reproduzido pela ferramenta. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| CFO-03 | CFO | Caixa e extrato, contas fixas, fluxo de 13 semanas, DRE, indicadores e vigia do caixa | Painel: PLANO_EXECUCAO · Financeiro completo; migracoes de caixa; tests/banco; tests/online/e2e_caixa.mjs (historico); sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Banco 25/25, tela 12/12, online 9/9. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| CFO-04 | CFO | Compras, contas a pagar, RT/comissão, margem realizada e painel executivo | Painel: ESTADO_ATUAL · P1; compras, contas a pagar e RT: fluxo congelado; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Bancos 16/16, 9/9 e 5/5. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| CFO-06 | CFO | Validar o caixa real com extrato de verdade | Painel: PROXIMA_SESSAO · item 2 | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Congelada | DRE e indicadores sem LACUNA por falta de extrato; alerta CAIXA_SEM_CONTAS resolvido. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CFO-07 | CFO | Contas fixas e dívidas: conferir o que veio do Formulário | Painel: PROXIMA_SESSAO · item 3 | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Congelada | Recorrentes conferidos e gerando contas corretas. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CFO-08 | CFO | Primeiro pedido real pelo fluxo completo | Painel: PROXIMA_SESSAO · item 5 | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Congelada | Um pedido real concluído sem ajuste manual no banco. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CFO-13 | CFO | Receitas recorrentes de contratos de suporte | Painel: PROXIMA_SESSAO · Próximo grande bloco | painel/documentacao | local 1f8f8ca | Claude | — | Congelada | Receita recorrente aparece no fluxo com fonte. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CFO-14 | CFO | NF integrada ao emissor | Painel: ESTADO_ATUAL · P1 e P2 | painel/documentacao | local 1f8f8ca | Fernando | Emissor de NF pago; regra da casa: so ferramentas gratuitas | Congelada | Decisão registrada; sem decisão, segue registro manual. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: BLOQUEADO) |
| CFO-16 | CFO | Preço de tabela dos produtos: conferir o preço sugerido | Painel: ESTADO_ATUAL · Operação comercial do zero (04/11) | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Congelada | Itens mais usados com preço de tabela da direção. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CSO-01 | CSO | Negociação ao Vivo, Calculadora e proposta em PDF | Painel: ESTADO_ATUAL; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Testes de domínio e telas passando. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| CSO-02 | CSO | Plano comercial: funil, canais, roteiros, showroom e eventos | Painel: ESTADO_ATUAL · 02/10; funil e canais: prospeccao; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Tela #/comercial testada. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| CSO-03 | CSO | Setor comercial (captação, atendimento, follow-up, pós-venda) | Painel: ESTADO_ATUAL · 24/10; tela #/comercial; BIB-0101 a BIB-0110; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Publicado em 07/10 e 24/10; testes de domínio, banco, motor e telas passando; CSO respondeu com dados reais. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| CSO-04 | CSO | Orçamento criado e salvo no VEOS | Painel: ESTADO_ATUAL · Operação comercial do zero (04/11); ESTADO_ATUAL 04/11: 21 verificacoes na API real e banco 18/18 (historico); sem teste reexecutado nes… | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Orçamento nasce, é versionado, vira proposta e pedido sem o Zoho. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| CSO-05 | CSO | Funil comercial próprio (leads e negócios) e agenda de atividades | Painel: ESTADO_ATUAL · Operação comercial do zero (04/11) | painel/documentacao | local 1f8f8ca | Claude | — | Congelada | Funil operando no VEOS e módulo do CRM desligável. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CSO-06 | CSO | Clientes e fornecedores próprios (unificando Books e CRM) | Painel: ESTADO_ATUAL · Operação comercial do zero (04/11); tabelas clientes e fornecedores; e2e_fornecedores.mjs | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Nenhuma tela exige o contato do Zoho. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CSO-09 | CSO | Dados reais nos catálogos do setor | Painel: PROXIMA_SESSAO · Decisões 5 | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Congelada | Setor usando dados reais por uma semana sem erro. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CSO-12 | CSO | Aprovar as regras de prospecção e mensagens (BIB-0107) | Painel: Biblioteca · BIB-0107 | painel/documentacao | local 1f8f8ca | Fernando | BIB-0107 (regras de prospeccao e mensagens) | Congelada | Regra registrada como decisão. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: DECISÃO DA VOICE) |
| CSO-14 | CSO | Operação comercial do zero: ferramentas de cada etapa | Painel: ESTADO_ATUAL · Operação comercial do zero (04/11); ESTADO_ATUAL 04/11; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Telas 172/172, domínio 152, banco 18/18, API real 21/21. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| CSO-15 | CSO | Primeiro uso real: primeiro cliente e primeiro orçamento | Painel: ESTADO_ATUAL · Operação comercial do zero (04/11) | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Congelada | Primeiro ORV-00001 enviado a um cliente real. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CSO-16 | CSO | Retomar os orçamentos antigos que ainda podem fechar | Painel: ESTADO_ATUAL · Operação comercial do zero (04/11) | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Congelada | Orçamentos vivos retomados e enviados. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CSO-18 | CSO | IA que executa: achar arquitetos, pegar o e-mail, preparar e enviar a apresentação | Painel: ESTADO_ATUAL · 10/11 (noite) — IA que executa; veos_encontrar_contatos, veos_preparar_email, veos_enviar_email (MCP); sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Servidor: 18/18 verificações; uso real da IA 2/2 (Gemini e Mistral). Falta conectar a Brevo (CIO-17) ou o Gmail (CIO-15… | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| CSO-19 | CSO | Primeira prospecção de verdade pela IA | Painel: ESTADO_ATUAL · 10/11 (noite) — IA que executa | painel/documentacao | local 1f8f8ca | Fernando | Autorizacao do Fernando para envio real; BIB-0107 | Congelada | 3 apresentações enviadas pelo VEOS (Brevo ou Gmail) e acompanhadas (entregue e resposta). | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CSO-17 | CSO | Lista de escritórios de arquitetura pelos dados abertos do CNPJ | Painel: ESTADO_ATUAL · 04/11 (estimativas, modelo de negócio, captação) | painel/documentacao | local 1f8f8ca | Claude | Dados abertos do CNPJ; LGPD | Congelada | Escritórios da região na Prospecção, atualizados todo mês. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| COO-01 | COO | Pedidos, estoque próprio, compras e recebimento | Painel: ESTADO_ATUAL; pedidos, estoque, compras e recebimento; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Bancos 17/17 e 16/16. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| COO-02 | COO | Obra no pedido, aceite, garantia e termo em PDF | Painel: ESTADO_ATUAL · P1; obra, aceite, garantia, termo em PDF; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Banco 11/11. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| COO-03 | COO | Catálogo de produtos próprio e estoque estratégico | Painel: ESTADO_ATUAL · Catálogo; catalogo de produtos e estoque estrategico; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Importação idempotente testada. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| COO-04 | COO | Mesclar o catálogo do VEOS com os itens do Zoho (BIB-0077) | Painel: PROXIMA_SESSAO · Para o FINAL | painel/documentacao | local 1f8f8ca | Claude | BIB-0077; migracao de catalogo (cadastro real) | Congelada | Um único catálogo, sem item duplicado. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| COO-05 | COO | Textos jurídicos do contrato e do termo de aceite | Painel: PROXIMA_SESSAO · Decisões 3 | painel/documentacao | local 1f8f8ca | Juridico | Advogado (contrato e termo de aceite) | Congelada | Contrato e termo emitidos com texto jurídico validado. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| COO-06 | COO | Validar anexos PDF e o fluxo de obra com login real | Painel: ESTADO_ATUAL · PDF | painel/documentacao | local 1f8f8ca | Fernando | Login real e anexos PDF; homologacao de obra congelada | Congelada | Fluxo executado com login real sem erro. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| COO-07 | COO | Procedimento de planejamento de obra nova no manual do COO | Painel: PROXIMA_SESSAO · Manuais | painel/documentacao | local 1f8f8ca | Claude | — | Congelada | Procedimento publicado no manual. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| COO-08 | COO | Alçada de compras e fornecedores | Painel: PROXIMA_SESSAO · Decisões 2 | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Congelada | Alçada registrada e usada pelo alerta. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: DECISÃO DA VOICE) |
| CIO-05 | CIO | Independência do Zoho: roteiro de desligamento | Painel: PROXIMA_SESSAO · Backlog 1 | painel/documentacao | local 1f8f8ca | Claude | Migracao de cadastros reais e desligamento do Zoho (nao autorizados) | Congelada | Todos os módulos com cobertura e Zoho dispensável. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CXO-01 | CXO | Setor, manual e catálogo de pós-venda | Painel: ESTADO_ATUAL · Setores vivos; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Validado pelo gerador de catálogo. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| CXO-02 | CXO | Aceite, garantia e aprendizado ao concluir o pedido | Painel: ESTADO_ATUAL · P1; sem teste reexecutado nesta matriz | codigo local + documentacao (nao conferido no publicado/Supabase) | local 1f8f8ca | Claude | — | Congelada | Banco 11/11 e 5/5. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: IMPLEMENTADO) |
| CXO-03 | CXO | Aprovar os prazos dos alertas e a política de garantia | Painel: ESTADO_ATUAL · P1; Setores vivos | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Congelada | Prazos e limites viram decisão. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CXO-04 | CXO | Contratos de suporte e chamados com dados reais | Painel: PROXIMA_SESSAO · Decisões 5 | painel/documentacao | local 1f8f8ca | Fernando | Acao ou decisao de Fernando | Congelada | Chamados reais passando pelo setor. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CXO-05 | CXO | Receita recorrente dos contratos de suporte | Painel: PROXIMA_SESSAO · Próximo grande bloco | painel/documentacao | local 1f8f8ca | Claude | — | Congelada | Contrato de suporte aparece no fluxo de caixa. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |
| CXO-06 | CXO | Indicadores de satisfação e retrabalho calculados | Painel: ESTADO_ATUAL · Setores vivos (Ainda não) | painel/documentacao | local 1f8f8ca | Claude | — | Congelada | Indicadores do CXO com valor e fonte. | Aguardar reabertura da secao 5 pelo Fernando | ADIADO-SEÇÃO-5 (base: PENDENTE) |

## 5. Duplicatas, sobreposições e divergências por ID

| ID | Observação |
|---|---|
| CFO-02 | sobrepoe CSO-04 e CSO-01 (orcamento) |
| CFO-04 | RT depende da decisao CSO-10 (BIB-0105) |
| CFO-06 | sobrepoe CFO-07 e CFO-08 (dados reais do financeiro) / 0 contas bancarias cadastradas no painel; financeiro operacional congelado |
| CFO-08 | sobrepoe CSO-15 (primeiro uso real) |
| CFO-09 | agrupado em CEO-03 (decidir propostas da Biblioteca) |
| CFO-10 | agrupado em CEO-04 (alcadas e precedencia de autoridade) |
| CFO-11 | Nao verificavel nesta maquina |
| CFO-12 | sobrepoe CEO-05 (aprovar Plano da VOICE) |
| CFO-13 | DUPLICATA de CXO-05 (mesma entrega: receita recorrente de contratos de suporte); manter este como mestre |
| CFO-15 | agrupado em CEO-07 (estrutura da empresa) |
| CFO-16 | sobrepoe COO-03 (catalogo/produtos) / Preco de tabela de produto: fluxo de produtos/orcamentos congelado |
| CSO-01 | sobrepoe CSO-04 e CFO-02 (orcamento/aprovacao comercial) |
| CSO-03 | Mistura prospeccao e pos-venda (congelados) |
| CSO-04 | sobrepoe CSO-01 e CFO-02 |
| CSO-05 | agenda de atividades sobreposta a SEC-04 / ESTADO_ATUAL P1-7 ja traz 'Levar ao funil' do CRM antigo (parcial); o painel diz so 'andamento' |
| CSO-06 | Fornecedores proprios ja existem (ESTADO_ATUAL 05/11); painel diz que faltam |
| CSO-07 | agrupado em CEO-03 |
| CSO-08 | mesma familia de CIO-12 e COO-07 (procedimentos faltantes nos manuais) |
| CSO-09 | sobrepoe CXO-04 (dados reais); BIB-0109 |
| CSO-10 | agrupado em CEO-03 |
| CSO-11 | agrupado em CEO-03; sobrepoe CMO-05 (metas de captacao) |
| CSO-13 | agrupado em CEO-07 |
| CSO-15 | sobrepoe CFO-08 e CEO-08 |
| CSO-18 | base de CSO-19 |
| CSO-17 | relacionado a CSO-18 e CSO-19 (prospeccao) |
| CMO-02 | Geracao de contatos toca prospeccao (congelada); a parte de graficos e independente |
| CMO-03 | agrupado em CEO-04 (alcadas) |
| CMO-05 | sobrepoe CSO-11 (metas) |
| CMO-06 | Calculo automatico dos indicadores: software; depende de dados reais |
| CMO-07 | agrupado em CEO-07 |
| CMO-09 | pre-requisito de CMO-10 |
| COO-04 | ligado a CIO-05 (independencia do Zoho) |
| COO-07 | mesma familia de CIO-12 e CSO-08 |
| COO-08 | agrupado em CEO-04; sobrepoe CFO-10 / Compras e fornecedores: fluxo congelado |
| COO-09 | agrupado em CEO-07 |
| CIO-01 | ESTADO_ATUAL cita SW veos-v13 (documento desatualizado) |
| CIO-02 | Painel cita MFA como feito, mas a auditoria encontrou 1 membro humano sem MFA e sem fator verificado (CIO-04) |
| CIO-04 | sobrepoe CHRO-03 e CEO-08 |
| CIO-05 | ligado a COO-04, CSO-05 e CSO-06 |
| CIO-06 | Painel diz pendente; o MCP ja cria. Parte que cria orcamento/cliente/conta toca fluxos congelados |
| CIO-09 | Declarado resolvido pelo Fernando; sem evidencia no repositorio (nao ha como provar aqui) |
| CIO-10 | ligado a CIO-13 e BIB-0104 |
| CIO-11 | Nao verificavel nesta maquina |
| CIO-12 | mesma familia de CSO-08 e COO-07 |
| CIO-13 | ligado a CIO-10 / Painel diz feito, mas a Biblioteca ainda tem 1 incidente com estado 'aberto' (contagem agregada de 21/12; nao confirmei se e o BIB-0104, sem ler o conteudo). Manter aberto ate haver comprovacao de encerramento |
| CIO-14 | agrupado em CEO-07 |
| CXO-03 | agrupado em CEO-04 (alcadas e politicas) |
| CXO-04 | sobrepoe CSO-09 |
| CXO-05 | DUPLICATA de CFO-13 (manter CFO-13 como mestre) |
| CXO-07 | agrupado em CEO-07 |
| CHRO-03 | sobrepoe CIO-04 |
| CHRO-04 | agrupado em CEO-04 |
| CHRO-07 | agrupado em CEO-07 |
| SEC-04 | SUPERADO EM PARTE por 'Agenda por pessoa' (ESTADO_ATUAL P1-6); sobrepoe CSO-05 / Painel diz pendente; a agenda existe. Falta validar no ambiente publicado |
| SEC-06 | agrupado em CEO-07 |
| CEO-03 | MESTRE do grupo: CFO-09, CSO-07, CSO-10, CSO-11; 14 propostas em consulta na Biblioteca (21/12) |
| CEO-04 | MESTRE do grupo de alcadas: CFO-10, CMO-03, COO-08, CHRO-04, CXO-03 |
| CEO-05 | sobrepoe CFO-12 |
| CEO-07 | MESTRE do grupo de estruturas: CFO-15, CSO-13, CMO-07, COO-09, CIO-14, CXO-07, CHRO-07, SEC-06 |
| CEO-08 | sobrepoe CIO-04 e CSO-15 |
| CEO-10 | Auditoria: 7 de 80 respostas. Blocos que dependem da secao 5 ficam adiados |
